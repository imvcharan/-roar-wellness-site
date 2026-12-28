import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isCmsSameOriginRequest } from "@/lib/cms-origin";
import { getCmsDatabase } from "@/lib/cms-db";
import { getCmsClientIp } from "@/lib/cms-client-ip";
import { consumeCmsRateLimit } from "@/lib/cms-rate-limit";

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
  const { eventType, pagePath } = body as Record<string, unknown>;
  if ((eventType !== "page_view" && eventType !== "appointment_submit")
    || typeof pagePath !== "string"
    || pagePath.length > 200
    || !pagePath.startsWith("/")
    || pagePath.startsWith("//")
    || pagePath.startsWith("/admin")
    || pagePath.includes("?")
    || pagePath.includes("#")
    || /[\r\n]/.test(pagePath)) {
    return NextResponse.json({ error: "Analytics event is invalid." }, { status: 400 });
  }
  if (eventType === "appointment_submit") {
    const hasConsent = request.headers.get("cookie")?.split(";")
      .some((part) => part.trim() === "roar_analytics_consent=1");
    if (!hasConsent) return NextResponse.json({ error: "Analytics consent is required." }, { status: 403 });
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
  await database.prepare("INSERT INTO cms_analytics_events (id, event_type, page_path) VALUES (?, ?, ?)")
    .run(randomUUID(), eventType, pagePath);
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
