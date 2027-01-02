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
  const totals = await database.prepare(`
    SELECT COUNT(*) AS enquiries
    FROM cms_enquiries
    WHERE created_at >= ? AND created_at < ?
  `).get(start, end);

  return NextResponse.json({
    data: {
      year,
      totalEnquiries: Number(totals?.enquiries ?? 0),
    },
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
