import { NextResponse } from "next/server";
import { isCmsAdmin } from "@/lib/cms-auth";
import { cmsAnalyticsReportingTimeZone, getCmsAnalyticsPeriod } from "@/lib/cms-analytics-date";
import { getCmsDatabase } from "@/lib/cms-db";

export const runtime = "nodejs";

interface Totals {
  page_views: number | null;
  appointment_requests: number | null;
  opted_in_appointment_requests: number | null;
}

async function periodTotals(start: string, end: string): Promise<Totals> {
  const database = getCmsDatabase();
  const [pageViews, appointmentRequests, optedInAppointmentRequests] = await Promise.all([
    database.prepare(`
      SELECT COUNT(*) AS page_views
      FROM cms_analytics_events
      WHERE event_type = 'page_view' AND created_at >= ? AND created_at < ?
    `).get(start, end),
    database.prepare(`
      SELECT COUNT(*) AS appointment_requests
      FROM cms_enquiries
      WHERE created_at >= ? AND created_at < ?
    `).get(start, end),
    database.prepare(`
      SELECT COUNT(*) AS opted_in_appointment_requests
      FROM cms_analytics_events
      WHERE event_type = 'appointment_submit' AND created_at >= ? AND created_at < ?
    `).get(start, end),
  ]);
  return {
    page_views: typeof pageViews?.page_views === "number" ? pageViews.page_views : null,
    appointment_requests: typeof appointmentRequests?.appointment_requests === "number" ? appointmentRequests.appointment_requests : null,
    opted_in_appointment_requests: typeof optedInAppointmentRequests?.opted_in_appointment_requests === "number"
      ? optedInAppointmentRequests.opted_in_appointment_requests
      : null,
  };
}

function conversionRate(totals: Totals): number | null {
  const views = totals.page_views ?? 0;
  return views ? Number((((totals.opted_in_appointment_requests ?? 0) / views) * 100).toFixed(2)) : null;
}

function percentChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export async function GET(request: Request) {
  if (!await isCmsAdmin()) return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
  const url = new URL(request.url);
  const requestedDays = Number(url.searchParams.get("days") || 30);
  const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
  const period = getCmsAnalyticsPeriod(new Date(), days);
  const start = period.start.toISOString();
  const end = period.end.toISOString();
  const previousStart = period.previousStart.toISOString();
  const [previous, totals] = await Promise.all([
    periodTotals(previousStart, start),
    periodTotals(start, end),
  ]);
  const database = getCmsDatabase();
  const [popularPages, latestPageView] = await Promise.all([
    database.prepare(`
      SELECT page_path, COUNT(*) AS views
      FROM cms_analytics_events
      WHERE event_type = 'page_view' AND created_at >= ? AND created_at < ?
      GROUP BY page_path ORDER BY views DESC, page_path LIMIT 10
    `).all(start, end),
    database.prepare(`
      SELECT to_char(
        MAX(created_at::timestamptz) AT TIME ZONE 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
      ) AS latest_page_view_at
      FROM cms_analytics_events
      WHERE event_type = 'page_view'
    `).get<{ latest_page_view_at: string | null }>(),
  ]);
  const reportingDaySql = `to_char(created_at::timestamptz AT TIME ZONE '${cmsAnalyticsReportingTimeZone}', 'YYYY-MM-DD')`;
  const [recordedViews, recordedRequests] = await Promise.all([
    database.prepare(`
      SELECT ${reportingDaySql} AS day, COUNT(*) AS page_views
      FROM cms_analytics_events
      WHERE event_type = 'page_view' AND created_at >= ? AND created_at < ?
      GROUP BY ${reportingDaySql} ORDER BY day
    `).all<{ day: string; page_views: number }>(start, end),
    database.prepare(`
      SELECT ${reportingDaySql} AS day, COUNT(*) AS appointment_requests
      FROM cms_enquiries
      WHERE created_at >= ? AND created_at < ?
      GROUP BY ${reportingDaySql} ORDER BY day
    `).all<{ day: string; appointment_requests: number }>(start, end),
  ]);
  const viewsByDay = new Map(recordedViews.map((day) => [day.day, day.page_views]));
  const requestsByDay = new Map(recordedRequests.map((day) => [day.day, day.appointment_requests]));
  const daily = period.dailyDates.map((day) => {
    return {
      day,
      page_views: viewsByDay.get(day) ?? 0,
      appointment_requests: requestsByDay.get(day) ?? 0,
    };
  });
  const currentViews = totals.page_views ?? 0;
  const currentRequests = totals.appointment_requests ?? 0;
  const previousViews = previous.page_views ?? 0;
  const previousRequests = previous.appointment_requests ?? 0;
  return NextResponse.json({
    data: {
      totals: { page_views: currentViews, appointment_requests: currentRequests, conversion_rate: conversionRate(totals) },
      previous: { page_views: previousViews, appointment_requests: previousRequests, conversion_rate: conversionRate(previous) },
      change: {
        page_views: percentChange(currentViews, previousViews),
        appointment_requests: percentChange(currentRequests, previousRequests),
      },
      popularPages,
      latestPageViewAt: latestPageView?.latest_page_view_at ?? null,
      days: daily,
      rangeDays: days,
      reportingTimeZone: cmsAnalyticsReportingTimeZone,
      retention: "12 months",
    },
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
