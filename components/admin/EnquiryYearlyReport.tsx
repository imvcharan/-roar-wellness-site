"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { cmsAnalyticsReportingTimeZone } from "@/lib/cms-analytics-date";
import { cmsRequest } from "@/services/cms-api";

interface EnquiryReport {
  year: number;
  totalEnquiries: number;
}

export function EnquiryYearlyReport() {
  const currentYear = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: cmsAnalyticsReportingTimeZone,
    year: "numeric",
  }).format(new Date()));
  const [year, setYear] = useState(currentYear - 1);
  const [data, setData] = useState<EnquiryReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const activeRequestId = ++requestId.current;
    setLoading(true);
    try {
      const result = await cmsRequest<{ data: EnquiryReport }>(`/api/cms/enquiry-report?year=${year}`);
      if (activeRequestId !== requestId.current) return;
      setData(result.data);
      setError("");
    } catch (loadError) {
      if (activeRequestId !== requestId.current) return;
      setError(loadError instanceof Error ? loadError.message : "Unable to load the yearly enquiry report.");
    } finally {
      if (activeRequestId === requestId.current) setLoading(false);
    }
  }, [year]);

  useEffect(() => { void load(); }, [load]);

  return (
    <section aria-labelledby="yearly-enquiry-total-title" className="space-y-5 rounded-xl border border-cms-border bg-cms-surface p-5 shadow-sm">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="yearly-enquiry-total-title" className="text-xl font-semibold text-cms-text">Yearly enquiry total</h2>
          <p className="mt-1 text-sm text-cms-muted">All enquiries received during the selected calendar year (IST).</p>
        </div>
        <label className="text-sm font-medium text-cms-text">
          <span className="sr-only">Report year</span>
          <select value={year} onChange={(event) => { setData(null); setError(""); setYear(Number(event.target.value)); }} className="rounded-lg border border-cms-border bg-white px-3 py-2">
            {[currentYear, currentYear - 1].map((optionYear) => <option key={optionYear} value={optionYear}>{optionYear}{optionYear === currentYear - 1 ? " (last year)" : ""}</option>)}
          </select>
        </label>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <article aria-live="polite" className="flex min-h-28 items-center justify-between gap-4 rounded-lg border border-cms-border p-5">
        <div>
          <p className="text-sm text-cms-muted">Total enquiries</p>
          <p className="mt-2 text-3xl font-bold text-cms-text">{loading && !data ? "—" : data?.totalEnquiries ?? "—"}</p>
          <p className="mt-1 text-xs text-cms-muted">{year} calendar year</p>
        </div>
        <Users size={20} aria-hidden="true" className="text-cms-primary" />
      </article>
    </section>
  );
}
