"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BarChart3, Eye, MailCheck, MessageCircle, Phone, RefreshCw, Users } from "lucide-react";
import { AnalyticsTrendCharts, PopularPageBars } from "@/components/analytics/AnalyticsVisuals";
import { readAnalyticsDeliveryStatus, type AnalyticsDeliveryStatus } from "@/components/site/AnalyticsConsent";
import { cmsRequest } from "@/services/cms-api";

interface Analytics {
  totals: { page_views: number; unique_visitors: number; phone_clicks: number; whatsapp_clicks: number; appointment_requests: number; conversion_rate: number | null };
  previous: { page_views: number; unique_visitors: number; phone_clicks: number; whatsapp_clicks: number; appointment_requests: number; conversion_rate: number | null };
  change: { page_views: number | null; unique_visitors: number | null; phone_clicks: number | null; whatsapp_clicks: number | null; appointment_requests: number | null };
  popularPages: { page_path: string; views: number }[];
  days: { day: string; page_views: number; appointment_requests: number }[];
  rangeDays: number;
  reportingTimeZone: string;
  latestPageViewAt: string | null;
  retention: string;
}

function formatAnalyticsDate(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));
}

export default function AnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [rangeDays, setRangeDays] = useState(30);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [deliveryStatus, setDeliveryStatus] = useState<AnalyticsDeliveryStatus | null>(null);
  const hasLoaded = useRef(false);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const activeRequestId = ++requestId.current;
    if (hasLoaded.current) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await cmsRequest<{ data: Analytics }>(`/api/cms/analytics?days=${rangeDays}`);
      if (activeRequestId !== requestId.current) return;
      setData(result.data);
      setError("");
      setLastUpdated(new Date());
    } catch (loadError) {
      if (activeRequestId !== requestId.current) return;
      setError(loadError instanceof Error ? loadError.message : "Unable to load analytics.");
    } finally {
      if (activeRequestId === requestId.current) {
        hasLoaded.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [rangeDays]);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(interval);
  }, [load]);

  useEffect(() => {
    const updateStatus = () => setDeliveryStatus(readAnalyticsDeliveryStatus());
    updateStatus();
    window.addEventListener("storage", updateStatus);
    window.addEventListener("roar:analytics-delivery-status", updateStatus);
    return () => {
      window.removeEventListener("storage", updateStatus);
      window.removeEventListener("roar:analytics-delivery-status", updateStatus);
    };
  }, []);

  const comparisonLabel = `vs previous ${rangeDays}-day period`;
  const changeLabel = (change: number | null | undefined) => change === null || change === undefined
    ? "No prior-period baseline"
    : `${change > 0 ? "+" : ""}${change}% ${comparisonLabel}`;
  const metrics = [
    {
      label: "Anonymous page views",
      value: data ? data.totals.page_views : "—",
      comparison: data ? changeLabel(data.change.page_views) : "No data available",
      current: data?.totals.page_views ?? 0,
      previous: data?.previous.page_views ?? 0,
      icon: Eye,
      tone: "text-[#695f53] bg-[#ede9dd]",
    },
    {
      label: "Consented unique browsers",
      value: data ? data.totals.unique_visitors : "—",
      comparison: data ? changeLabel(data.change.unique_visitors) : "No data available",
      current: data?.totals.unique_visitors ?? 0,
      previous: data?.previous.unique_visitors ?? 0,
      icon: Users,
      tone: "text-cms-primary bg-cms-background",
    },
    {
      label: "Phone-link clicks",
      value: data ? data.totals.phone_clicks : "—",
      comparison: data ? changeLabel(data.change.phone_clicks) : "No data available",
      current: data?.totals.phone_clicks ?? 0,
      previous: data?.previous.phone_clicks ?? 0,
      icon: Phone,
      tone: "text-cms-primary bg-cms-background",
    },
    {
      label: "WhatsApp-link clicks",
      value: data ? data.totals.whatsapp_clicks : "—",
      comparison: data ? changeLabel(data.change.whatsapp_clicks) : "No data available",
      current: data?.totals.whatsapp_clicks ?? 0,
      previous: data?.previous.whatsapp_clicks ?? 0,
      icon: MessageCircle,
      tone: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Appointment & contact requests",
      value: data ? data.totals.appointment_requests : "—",
      comparison: data ? changeLabel(data.change.appointment_requests) : "No data available",
      current: data?.totals.appointment_requests ?? 0,
      previous: data?.previous.appointment_requests ?? 0,
      icon: MailCheck,
      tone: "text-emerald-700 bg-emerald-50",
    },
    { label: "Opted-in request rate", value: !data || data.totals.conversion_rate == null ? "—" : `${data.totals.conversion_rate}%`, comparison: data ? "Opted-in requests / anonymous page views" : "No data available", icon: BarChart3, tone: "text-cms-primary bg-cms-background" },
  ];

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wider text-cms-primary">Website insights</p>
        <h1 className="mt-1 text-3xl font-bold text-cms-text">Analytics</h1>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-cms-muted">Reports use {data?.reportingTimeZone ?? "Asia/Kolkata"} (IST). Unique-browser counts require optional analytics consent.</p>
            <div className="flex flex-wrap items-center gap-3">
              {lastUpdated && <span className="text-xs text-cms-muted">Updated {lastUpdated.toLocaleTimeString()}</span>}
              <button type="button" onClick={() => void load()} disabled={loading || refreshing} className="inline-flex items-center gap-2 rounded-lg border border-cms-border bg-cms-surface px-3 py-2 text-sm font-medium text-cms-text disabled:opacity-60">
                <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /> Refresh
              </button>
              <label className="text-sm font-medium text-cms-text">
                <span className="sr-only">Analytics date range</span>
                <select
                  value={rangeDays}
                  onChange={(event) => {
                    requestId.current += 1;
                    setData(null);
                    setError("");
                    setLastUpdated(null);
                    setRangeDays(Number(event.target.value));
                  }}
                  className="rounded-lg border border-cms-border bg-cms-surface px-3 py-2"
                >
                  <option value={7}>Last 7 days</option>
                  <option value={30}>Last 30 days</option>
                  <option value={90}>Last 90 days</option>
                </select>
              </label>
            </div>
          </div>
        </div>
      </header>
      <p className="rounded-lg border border-cms-border bg-[#ede9dd] p-3 text-sm text-cms-text">
        Page views and phone/WhatsApp link clicks are anonymous aggregate counts and work whether optional analytics is accepted or declined. Unique browsers and Google Analytics require opt-in; unique-browser counts are approximate and limited to consenting browsers, not verified people. Clicks do not confirm a call connected or a WhatsApp message was sent. No contact form values or raw IP addresses are stored in analytics. Events are deleted after 12 months.
      </p>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
        {error}{data && lastUpdated ? ` Showing the last successful ${data.rangeDays}-day results, updated ${lastUpdated.toLocaleTimeString()}.` : ""}
      </p>}
      {data && <p role="status" className="rounded-lg border border-cms-border bg-cms-surface px-4 py-3 text-sm text-cms-muted">
        {data.latestPageViewAt
          ? `Latest page view received: ${formatAnalyticsDate(data.latestPageViewAt, data.reportingTimeZone)}.`
          : "No page-view event has reached the analytics API yet."}
        {deliveryStatus && ` Last event from this browser ${deliveryStatus.status === "recorded" ? "was recorded" : `failed${deliveryStatus.httpStatus ? ` (HTTP ${deliveryStatus.httpStatus})` : ""}`} at ${formatAnalyticsDate(deliveryStatus.attemptedAt, data.reportingTimeZone)}.`}
      </p>}
      <section aria-label="Website metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(({ label, value, comparison, current, previous, icon: Icon, tone }) => <article key={label} className="rounded-xl border border-cms-border bg-cms-surface p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-cms-muted">{label}</p><span className={`rounded-xl p-2 ${tone}`}><Icon size={19} /></span>
          </div>
          <p className="mt-4 text-3xl font-bold text-cms-text">{loading && !data ? "—" : value}</p>
          <p className="mt-2 text-xs text-cms-muted">{comparison}</p>
          {data && typeof current === "number" && typeof previous === "number" && <div className="mt-4 space-y-2" aria-label={`${label} period comparison`}>
            {[
              { name: `Current ${rangeDays} days`, amount: current, color: "bg-cms-primary" },
              { name: `Previous ${rangeDays} days`, amount: previous, color: "bg-[#c9c0b5]" },
            ].map((period) => {
              const scale = Math.max(1, current, previous);
              return <div key={period.name} className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-2 text-[11px] text-cms-muted">
                <span>{period.name}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-cms-background">
                  <span className={`block h-full rounded-full ${period.color}`} style={{ width: `${(period.amount / scale) * 100}%` }} />
                </span>
                <span className="text-right font-medium text-cms-text">{period.amount}</span>
              </div>;
            })}
          </div>}
        </article>)}
      </section>
      <div className="space-y-6">
        <section className="rounded-xl border border-cms-border bg-cms-surface shadow-sm">
          <div className="flex items-center gap-2 border-b border-cms-border px-5 py-4"><BarChart3 size={18} className="text-cms-primary" /><div><h2 className="font-semibold text-cms-text">Daily activity</h2><p className="mt-1 text-sm text-cms-muted">Trends for the last {data?.rangeDays ?? rangeDays} days. Each chart uses its own scale.</p></div></div>
          {data ? <AnalyticsTrendCharts days={data.days} /> : <p className="p-5 text-sm text-cms-muted">{loading || refreshing ? "Loading analytics data…" : "Analytics trend data is unavailable."}</p>}
        </section>
        <section className="rounded-xl border border-cms-border bg-cms-surface shadow-sm">
          <div className="border-b border-cms-border px-5 py-4"><h2 className="font-semibold text-cms-text">Popular pages</h2><p className="mt-1 text-sm text-cms-muted">Share of anonymous page views over the last {data?.rangeDays ?? rangeDays} days.</p></div>
          {data ? <PopularPageBars pages={data.popularPages} totalViews={data.totals.page_views} /> : <p className="p-5 text-sm text-cms-muted">{loading || refreshing ? "Loading page data…" : "Popular page data is unavailable."}</p>}
        </section>
      </div>
    </div>
  );
}
