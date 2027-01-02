export const cmsAnalyticsReportingTimeZone = "Asia/Kolkata";

const dayMilliseconds = 24 * 60 * 60 * 1000;
const reportingDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: cmsAnalyticsReportingTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function dateKeyInReportingTimeZone(value: Date): string {
  const parts = reportingDateFormatter.formatToParts(value);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) throw new Error("Could not determine the analytics reporting date.");
  return `${year}-${month}-${day}`;
}

function reportingDayStart(value: Date): Date {
  return new Date(`${dateKeyInReportingTimeZone(value)}T00:00:00+05:30`);
}

export function getCmsAnalyticsPeriod(now: Date, numberOfDays: number) {
  if (!Number.isInteger(numberOfDays) || numberOfDays < 1) {
    throw new RangeError("Analytics period must be a positive whole number of days.");
  }

  const currentDayStart = reportingDayStart(now);
  const start = new Date(currentDayStart.getTime() - (numberOfDays - 1) * dayMilliseconds);
  const end = new Date(currentDayStart.getTime() + dayMilliseconds);
  const previousStart = new Date(start.getTime() - numberOfDays * dayMilliseconds);
  const dailyDates = Array.from({ length: numberOfDays }, (_, index) =>
    dateKeyInReportingTimeZone(new Date(start.getTime() + index * dayMilliseconds)));

  return { start, end, previousStart, dailyDates };
}

export function getCmsAnalyticsYearPeriod(year: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 9998) {
    throw new RangeError("Analytics year must be a four-digit calendar year.");
  }
  return {
    start: new Date(`${year}-01-01T00:00:00+05:30`),
    end: new Date(`${year + 1}-01-01T00:00:00+05:30`),
  };
}
