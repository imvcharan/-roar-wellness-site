import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cmsAnalyticsReportingTimeZone,
  getCmsAnalyticsPeriod,
  getCmsAnalyticsMonthPeriod,
  getCmsAnalyticsYearPeriod,
} from "../lib/cms-analytics-date";

describe("CMS analytics reporting periods", () => {
  it("uses Asia/Kolkata midnight boundaries and local calendar dates", () => {
    const period = getCmsAnalyticsPeriod(new Date("2026-12-28T18:29:59.999Z"), 7);

    assert.equal(cmsAnalyticsReportingTimeZone, "Asia/Kolkata");
    assert.equal(period.start.toISOString(), "2026-12-21T18:30:00.000Z");
    assert.equal(period.end.toISOString(), "2026-12-28T18:30:00.000Z");
    assert.equal(period.previousStart.toISOString(), "2026-12-14T18:30:00.000Z");
    assert.deepEqual(period.dailyDates, [
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
      "2026-12-28",
    ]);
  });

  it("starts the new reporting day exactly at midnight IST", () => {
    const period = getCmsAnalyticsPeriod(new Date("2026-12-28T18:30:00.000Z"), 7);

    assert.equal(period.start.toISOString(), "2026-12-22T18:30:00.000Z");
    assert.equal(period.dailyDates[6], "2026-12-29");
  });

  it("uses IST calendar-year boundaries for yearly reports", () => {
    const period = getCmsAnalyticsYearPeriod(2026);

    assert.equal(period.start.toISOString(), "2025-12-31T18:30:00.000Z");
    assert.equal(period.end.toISOString(), "2026-12-31T18:30:00.000Z");
  });

  it("uses IST calendar-month boundaries, including year rollover", () => {
    const february = getCmsAnalyticsMonthPeriod(2027, 2);
    assert.equal(february.start.toISOString(), "2027-01-31T18:30:00.000Z");
    assert.equal(february.end.toISOString(), "2027-02-28T18:30:00.000Z");

    const december = getCmsAnalyticsMonthPeriod(2026, 12);
    assert.equal(december.start.toISOString(), "2026-11-30T18:30:00.000Z");
    assert.equal(december.end.toISOString(), "2026-12-31T18:30:00.000Z");
  });

  it("rejects invalid months", () => {
    assert.throws(() => getCmsAnalyticsMonthPeriod(2026, 0), RangeError);
    assert.throws(() => getCmsAnalyticsMonthPeriod(2026, 13), RangeError);
  });

  it("rejects years outside the supported four-digit range", () => {
    assert.throws(() => getCmsAnalyticsYearPeriod(1999), RangeError);
  });
});
