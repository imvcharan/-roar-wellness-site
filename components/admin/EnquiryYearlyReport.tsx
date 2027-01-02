"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BarChart3, MailCheck, RefreshCw, Users } from "lucide-react";
import { cmsAnalyticsReportingTimeZone } from "@/lib/cms-analytics-date";
import { cmsRequest } from "@/services/cms-api";

interface EnquiryReport {
  year: number;
  reportingTimeZone: string;
  retention: string;
  totals: {
    enquiries: number;
    emailSent: number;
    emailPending: number;
    emailRetrying: number;
    emailFailed: number;
    emailNotQueued: number;
  };
  monthly: { month: string; enquiries: number; emailSent: number }[];
  sources: { source: string; enquiries: number }[];
  statuses: { status: string; enquiries: number }[];
}

const monthFormatter = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });

function monthLabel(value: string): string {
  return monthFormatter.format(new Date(`${value}-01T00:00:00Z`));
}

function Breakdown({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <section>
      <h3 className="text-sm font-semibold text-cms-text">{title}</h3>
      {items.length ? <ul className="mt-3 space-y-3">
        {items.map((item) => <li key={item.label}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="capitalize text-cms-muted">{item.label}</span>
            <span className="font-medium text-cms-text">{item.value}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-cms-background">
            <div className="h-full rounded-full bg-cms-primary" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </li>)}
      </ul> : <p className="mt-3 text-sm text-cms-muted">No records for this year.</p>}
    </section>
  );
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

  const metrics = [
    { label: "Backend enquiries", value: data?.totals.enquiries, icon: Users },
    { label: "Email sent", value: data?.totals.emailSent, icon: MailCheck },
    { label: "Waiting to send", value: data?.totals.emailPending, icon: RefreshCw },
    { label: "Retrying", value: data?.totals.emailRetrying, icon: RefreshCw },
    { label: "Delivery exhausted", value: data?.totals.emailFailed, icon: MailCheck },
    { label: "No alert queued", value: data?.totals.emailNotQueued, icon: BarChart3 },
  ];

  return (
    <section aria-labelledby="yearly-lead-report-title" className="space-y-5 rounded-xl border border-cms-border bg-cms-surface p-5 shadow-sm">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="yearly-lead-report-title" className="text-xl font-semibold text-cms-text">Yearly lead report</h2>
          <p className="mt-1 text-sm text-cms-muted">Enquiry records and notification delivery by calendar year (IST).</p>
        </div>
        <label className="text-sm font-medium text-cms-text">
          <span className="sr-only">Report year</span>
          <select value={year} onChange={(event) => { setData(null); setError(""); setYear(Number(event.target.value)); }} className="rounded-lg border border-cms-border bg-white px-3 py-2">
            {[currentYear, currentYear - 1].map((optionYear) => <option key={optionYear} value={optionYear}>{optionYear}{optionYear === currentYear - 1 ? " (last year)" : ""}</option>)}
          </select>
        </label>
      </header>

      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        This report counts enquiries still stored by the backend. Records and their email delivery details are automatically deleted after {data?.retention ?? "12 months"}, so older totals may be incomplete. “Email sent” means the mail server accepted the message, not confirmed inbox delivery.
      </p>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <div aria-live="polite" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(({ label, value, icon: Icon }) => <article key={label} className="rounded-lg border border-cms-border p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-cms-muted">{label}</p>
            <Icon size={17} className="text-cms-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold text-cms-text">{loading && !data ? "—" : value ?? "—"}</p>
        </article>)}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section>
          <h3 className="text-sm font-semibold text-cms-text">Monthly enquiries and emails sent</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[22rem] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-cms-muted">
                <tr><th className="pb-2 font-medium">Month</th><th className="pb-2 text-right font-medium">Enquiries</th><th className="pb-2 text-right font-medium">Email sent</th></tr>
              </thead>
              <tbody className="divide-y divide-cms-border">
                {data?.monthly.map((item) => <tr key={item.month}>
                  <th scope="row" className="py-2 font-medium text-cms-text">{monthLabel(item.month)}</th>
                  <td className="py-2 text-right text-cms-text">{item.enquiries}</td>
                  <td className="py-2 text-right text-cms-text">{item.emailSent}</td>
                </tr>)}
                {!data && <tr><td colSpan={3} className="py-4 text-cms-muted">{loading ? "Loading yearly report…" : "Yearly report is unavailable."}</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <div className="grid content-start gap-6 sm:grid-cols-2 lg:grid-cols-1">
          <Breakdown title="Enquiries by source" items={(data?.sources ?? []).map(({ source, enquiries }) => ({ label: source, value: enquiries }))} />
          <Breakdown title="Enquiries by status" items={(data?.statuses ?? []).map(({ status, enquiries }) => ({ label: status, value: enquiries }))} />
        </div>
      </div>
    </section>
  );
}
