"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { cmsAnalyticsReportingTimeZone } from "@/lib/cms-analytics-date";
import { cmsRequest } from "@/services/cms-api";

interface EnquiryReport {
  year: number;
  month: number | null;
  totalEnquiries: number;
}

const monthNames = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" })
    .format(new Date(Date.UTC(2020, index, 1))));

export function EnquiryYearlyReport() {
  const currentYear = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: cmsAnalyticsReportingTimeZone,
    year: "numeric",
  }).format(new Date()));
  const currentMonth = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: cmsAnalyticsReportingTimeZone,
    month: "numeric",
  }).format(new Date()));
  const [periodType, setPeriodType] = useState<"year" | "month">("year");
  const [year, setYear] = useState(currentYear - 1);
  const [month, setMonth] = useState(currentMonth);
  const [data, setData] = useState<EnquiryReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const activeRequestId = ++requestId.current;
    setLoading(true);
    try {
      const monthParam = periodType === "month" ? `&month=${month}` : "";
      const result = await cmsRequest<{ data: EnquiryReport }>(`/api/cms/enquiry-report?year=${year}${monthParam}`);
      if (activeRequestId !== requestId.current) return;
      setData(result.data);
      setError("");
    } catch (loadError) {
      if (activeRequestId !== requestId.current) return;
      setError(loadError instanceof Error ? loadError.message : "Unable to load the yearly enquiry report.");
    } finally {
      if (activeRequestId === requestId.current) setLoading(false);
    }
  }, [month, periodType, year]);

  useEffect(() => { void load(); }, [load]);

  return (
    <section aria-labelledby="enquiry-total-title" className="space-y-5 rounded-xl border border-cms-border bg-cms-surface p-5 shadow-sm">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="enquiry-total-title" className="text-xl font-semibold text-cms-text">{periodType === "year" ? "Yearly enquiry total" : "Monthly enquiry total"}</h2>
          <p className="mt-1 text-sm text-cms-muted">All enquiries received during the selected {periodType === "year" ? "calendar year" : "calendar month"} (IST).</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="text-sm font-medium text-cms-text">
            <span className="sr-only">Report period</span>
            <select value={periodType} onChange={(event) => { setData(null); setError(""); setPeriodType(event.target.value as "year" | "month"); }} className="rounded-lg border border-cms-border bg-white px-3 py-2">
              <option value="year">Yearly</option>
              <option value="month">Monthly</option>
            </select>
          </label>
          {periodType === "month" && <label className="text-sm font-medium text-cms-text">
            <span className="sr-only">Report month</span>
            <select value={month} onChange={(event) => { setData(null); setError(""); setMonth(Number(event.target.value)); }} className="rounded-lg border border-cms-border bg-white px-3 py-2">
              {monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </select>
          </label>}
          <label className="text-sm font-medium text-cms-text">
            <span className="sr-only">Report year</span>
            <select value={year} onChange={(event) => { setData(null); setError(""); setYear(Number(event.target.value)); }} className="rounded-lg border border-cms-border bg-white px-3 py-2">
              {Array.from({ length: currentYear - 1999 }, (_, index) => currentYear - index).map((optionYear) => <option key={optionYear} value={optionYear}>{optionYear}</option>)}
            </select>
          </label>
        </div>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <article aria-live="polite" className="flex min-h-28 items-center justify-between gap-4 rounded-lg border border-cms-border p-5">
        <div>
          <p className="text-sm text-cms-muted">Total enquiries</p>
          <p className="mt-2 text-3xl font-bold text-cms-text">{loading && !data ? "—" : data?.totalEnquiries ?? "—"}</p>
          <p className="mt-1 text-xs text-cms-muted">{periodType === "month" ? `${monthNames[month - 1]} ${year}` : `${year} calendar year`}</p>
        </div>
        <Users size={20} aria-hidden="true" className="text-cms-primary" />
      </article>
    </section>
  );
}
