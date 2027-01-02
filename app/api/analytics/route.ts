import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isCmsSameOriginRequest } from "@/lib/cms-origin";
import { getCmsDatabase } from "@/lib/cms-db";
import { getCmsClientIp } from "@/lib/cms-client-ip";
import { consumeCmsRateLimit } from "@/lib/cms-rate-limit";
import { getCmsAnalyticsVisitorEventId } from "@/lib/cms-analytics-visitor";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isCmsSameOriginRequest(request)) return NextResponse.json({ error: "Same-origin requests only." }, { status: 403 });
  if (Number(request.headers.get("content-length") || 0) > 4096) {
    return NextResponse.json({ error: "Analytics event is too large." }, { status: 413 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Analytics event is invalid." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Analytics event is invalid." }, { status: 400 });
  }
  const { eventType, pagePath, visitorId } = body as Record<string, unknown>;
  if (!["page_view", "appointment_submit", "phone_click", "whatsapp_click", "visitor_presence"].includes(String(eventType))
    || typeof pagePath !== "string"
    || pagePath.length > 200
    || !pagePath.startsWith("/")
    || pagePath.startsWith("//")
    || pagePath.startsWith("/admin")
    || pagePath.includes("?")
    || pagePath.includes("#")
    || /[\r\n]/.test(pagePath)
    || (visitorId !== undefined && (typeof visitorId !== "string"
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)))
    || (visitorId !== undefined && eventType !== "page_view" && eventType !== "visitor_presence")
    || (eventType === "visitor_presence" && visitorId === undefined)) {
    return NextResponse.json({ error: "Analytics event is invalid." }, { status: 400 });
  }
  const hasConsent = request.headers.get("cookie")?.split(";")
    .some((part) => part.trim() === "roar_analytics_consent=1");
  if ((eventType === "appointment_submit" || visitorId !== undefined) && !hasConsent) {
    return NextResponse.json({ error: "Analytics consent is required." }, { status: 403 });
  }
  const clientIp = getCmsClientIp(request);
  if (clientIp) {
    const isPageView = eventType === "page_view";
    const rateLimit = await consumeCmsRateLimit(
      isPageView ? "anonymous-page-views" : "analytics-events",
      clientIp,
      isPageView ? 3000 : 120,
      60 * 60,
    );
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many analytics events were submitted." },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds), "Cache-Control": "no-store" } },
      );
    }
  }
  const database = getCmsDatabase();
  if (visitorId !== undefined) {
    const secret = process.env.CMS_SESSION_SECRET?.trim();
    if (!secret || secret.length < 32) throw new Error("CMS_SESSION_SECRET must be configured to record consented visitor counts.");
    const visitorEventId = getCmsAnalyticsVisitorEventId(visitorId, secret);
    await database.prepare(`
      INSERT INTO cms_analytics_events (id, event_type, page_path, created_at)
      VALUES (?, 'unique_visitor', '/', ?)
      ON CONFLICT (id) DO UPDATE SET created_at = EXCLUDED.created_at
    `).run(visitorEventId, new Date().toISOString());
  }
  if (eventType !== "visitor_presence") {
    await database.prepare("INSERT INTO cms_analytics_events (id, event_type, page_path) VALUES (?, ?, ?)")
      .run(randomUUID(), eventType, pagePath);
  }
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
