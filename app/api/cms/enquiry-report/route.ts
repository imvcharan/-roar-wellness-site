import { NextResponse } from "next/server";
import { isCmsAdmin } from "@/lib/cms-auth";
import { cmsAnalyticsReportingTimeZone, getCmsAnalyticsMonthPeriod, getCmsAnalyticsYearPeriod } from "@/lib/cms-analytics-date";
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

function parseMonth(value: string | null): number | null | undefined {
  if (value === null) return undefined;
  if (!/^\d{1,2}$/.test(value)) return null;
  const month = Number(value);
  return month >= 1 && month <= 12 ? month : null;
}

export async function GET(request: Request) {
  if (!await isCmsAdmin()) {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
  }

  const currentYear = currentReportingYear(new Date());
  const params = new URL(request.url).searchParams;
  const year = parseYear(params.get("year"), currentYear);
  const month = parseMonth(params.get("month"));
  if (year === null) {
    return NextResponse.json({ error: `Choose a calendar year from 2000 to ${currentYear}.` }, { status: 400 });
  }
  if (month === null) {
    return NextResponse.json({ error: "Choose a month from 1 to 12." }, { status: 400 });
  }

  const period = month === undefined ? getCmsAnalyticsYearPeriod(year) : getCmsAnalyticsMonthPeriod(year, month);
  const start = period.start.toISOString();
  const end = period.end.toISOString();
  const database = getCmsDatabase();
  const totals = await database.prepare(`
    SELECT COUNT(*) AS enquiries
    FROM cms_enquiries
    WHERE created_at >= ? AND created_at < ?
  `).get(start, end);

  return NextResponse.json({
    data: {
      year,
      month: month ?? null,
      totalEnquiries: Number(totals?.enquiries ?? 0),
    },
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
