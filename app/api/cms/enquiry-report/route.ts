import { NextResponse } from "next/server";
import { isCmsAdmin } from "@/lib/cms-auth";
import { cmsAnalyticsReportingTimeZone, getCmsAnalyticsYearPeriod } from "@/lib/cms-analytics-date";
import { getCmsDatabase } from "@/lib/cms-db";

export const runtime = "nodejs";

function currentReportingYear(now: Date): number {
  const year = new Intl.DateTimeFormat("en-US", {
    timeZone: cmsAnalyticsReportingTimeZone,
    year: "numeric",
  }).format(now);
  return Number(year);
}

function parseYear(value: string | null, currentYear: number): number | null {
  if (value === null) return currentYear - 1;
  if (!/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= 2000 && year <= currentYear ? year : null;
}

export async function GET(request: Request) {
  if (!await isCmsAdmin()) {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
  }

  const currentYear = currentReportingYear(new Date());
  const year = parseYear(new URL(request.url).searchParams.get("year"), currentYear);
  if (year === null) {
    return NextResponse.json({ error: `Choose a calendar year from 2000 to ${currentYear}.` }, { status: 400 });
  }

  const period = getCmsAnalyticsYearPeriod(year);
  const start = period.start.toISOString();
  const end = period.end.toISOString();
  const database = getCmsDatabase();
  const [totals, monthly, sources, statuses] = await Promise.all([
    database.prepare(`
      SELECT COUNT(*) AS enquiries,
        SUM(CASE WHEN o.sent_at IS NOT NULL THEN 1 ELSE 0 END) AS email_sent,
        SUM(CASE WHEN o.enquiry_id IS NOT NULL AND o.sent_at IS NULL AND o.attempts = 0 THEN 1 ELSE 0 END) AS email_pending,
        SUM(CASE WHEN o.enquiry_id IS NOT NULL AND o.sent_at IS NULL AND o.attempts BETWEEN 1 AND 7 THEN 1 ELSE 0 END) AS email_retrying,
        SUM(CASE WHEN o.enquiry_id IS NOT NULL AND o.sent_at IS NULL AND o.attempts >= 8 THEN 1 ELSE 0 END) AS email_failed,
        SUM(CASE WHEN o.enquiry_id IS NULL THEN 1 ELSE 0 END) AS email_not_queued
      FROM cms_enquiries e
      LEFT JOIN cms_notification_outbox o ON o.enquiry_id = e.id
      WHERE e.created_at >= ? AND e.created_at < ?
    `).get(start, end),
    database.prepare(`
      SELECT to_char(e.created_at::timestamptz AT TIME ZONE '${cmsAnalyticsReportingTimeZone}', 'YYYY-MM') AS month,
        COUNT(*) AS enquiries,
        SUM(CASE WHEN o.sent_at IS NOT NULL THEN 1 ELSE 0 END) AS email_sent
      FROM cms_enquiries e
      LEFT JOIN cms_notification_outbox o ON o.enquiry_id = e.id
      WHERE e.created_at >= ? AND e.created_at < ?
      GROUP BY month ORDER BY month
    `).all<{ month: string; enquiries: number; email_sent: number | null }>(start, end),
    database.prepare(`
      SELECT source, COUNT(*) AS enquiries
      FROM cms_enquiries
      WHERE created_at >= ? AND created_at < ?
      GROUP BY source ORDER BY enquiries DESC, source
    `).all<{ source: string; enquiries: number }>(start, end),
    database.prepare(`
      SELECT status, COUNT(*) AS enquiries
      FROM cms_enquiries
      WHERE created_at >= ? AND created_at < ?
      GROUP BY status ORDER BY enquiries DESC, status
    `).all<{ status: string; enquiries: number }>(start, end),
  ]);
  const monthlyByKey = new Map(monthly.map((item) => [item.month, item]));

  return NextResponse.json({
    data: {
      year,
      reportingTimeZone: cmsAnalyticsReportingTimeZone,
      retention: "12 months",
      totals: {
        enquiries: Number(totals?.enquiries ?? 0),
        emailSent: Number(totals?.email_sent ?? 0),
        emailPending: Number(totals?.email_pending ?? 0),
        emailRetrying: Number(totals?.email_retrying ?? 0),
        emailFailed: Number(totals?.email_failed ?? 0),
        emailNotQueued: Number(totals?.email_not_queued ?? 0),
      },
      monthly: Array.from({ length: 12 }, (_, index) => {
        const month = `${year}-${String(index + 1).padStart(2, "0")}`;
        const data = monthlyByKey.get(month);
        return { month, enquiries: Number(data?.enquiries ?? 0), emailSent: Number(data?.email_sent ?? 0) };
      }),
      sources,
      statuses,
    },
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
