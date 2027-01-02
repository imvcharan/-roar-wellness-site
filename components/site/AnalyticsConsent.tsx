"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const consentKey = "roar-analytics-consent";
const deliveryStatusKey = "roar-analytics-delivery-status";
const visitorIdKey = "roar-analytics-visitor-id";
const googleAnalyticsId = "G-8WX5X4XKGG";

export interface AnalyticsDeliveryStatus {
  status: "recorded" | "failed";
  attemptedAt: string;
  httpStatus: number | null;
}

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: [string, ...unknown[]]) => void;
  }
}

export function readAnalyticsDeliveryStatus(): AnalyticsDeliveryStatus | null {
  try {
    const stored = localStorage.getItem(deliveryStatusKey);
    if (!stored) return null;
    const value: unknown = JSON.parse(stored);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const status = value as Record<string, unknown>;
    if ((status.status !== "recorded" && status.status !== "failed")
      || typeof status.attemptedAt !== "string"
      || !Number.isFinite(Date.parse(status.attemptedAt))
      || (status.httpStatus !== null && typeof status.httpStatus !== "number")) return null;
    return {
      status: status.status,
      attemptedAt: status.attemptedAt,
      httpStatus: status.httpStatus,
    };
  } catch (error) {
    console.error("Unable to read analytics delivery status.", error);
    return null;
  }
}

function saveAnalyticsDeliveryStatus(status: AnalyticsDeliveryStatus): void {
  try {
    localStorage.setItem(deliveryStatusKey, JSON.stringify(status));
    window.dispatchEvent(new Event("roar:analytics-delivery-status"));
  } catch (error) {
    console.error("Unable to save analytics delivery status.", error);
  }
}

type AnalyticsEventType = "page_view" | "appointment_submit" | "phone_click" | "whatsapp_click" | "visitor_presence";

function getOrCreateVisitorId(): string | null {
  try {
    if (localStorage.getItem(consentKey) !== "accepted") return null;
    const stored = localStorage.getItem(visitorIdKey);
    if (stored && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored)) return stored;
    const visitorId = crypto.randomUUID();
    localStorage.setItem(visitorIdKey, visitorId);
    return visitorId;
  } catch (error) {
    console.error("Unable to read or create the analytics visitor identifier.", error);
    return null;
  }
}

function clearVisitorId(): void {
  try {
    localStorage.removeItem(visitorIdKey);
  } catch (error) {
    console.error("Unable to remove the analytics visitor identifier.", error);
  }
}

function sendAnalyticsEvent(eventType: AnalyticsEventType, pagePath: string, visitorId?: string): void {
  void fetch("/api/analytics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: eventType === "appointment_submit" || visitorId ? "same-origin" : "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    keepalive: true,
    body: JSON.stringify({ eventType, pagePath, ...(visitorId ? { visitorId } : {}) }),
  }).then((response) => {
    const status: AnalyticsDeliveryStatus = {
      status: response.ok ? "recorded" : "failed",
      attemptedAt: new Date().toISOString(),
      httpStatus: response.status,
    };
    saveAnalyticsDeliveryStatus(status);
    if (!response.ok) console.error("Unable to record site analytics.", response.status);
  }).catch((error: unknown) => {
    saveAnalyticsDeliveryStatus({ status: "failed", attemptedAt: new Date().toISOString(), httpStatus: null });
    console.error("Unable to record site analytics.", error);
  });
}

export function recordAnonymousPageView(pagePath: string): void {
  sendAnalyticsEvent("page_view", pagePath);
}

export function recordOptedInAnalytics(eventType: "appointment_submit", pagePath: string): void {
  try {
    if (localStorage.getItem(consentKey) !== "accepted") return;
    sendAnalyticsEvent(eventType, pagePath);
  } catch (error) {
    console.error("Unable to read analytics consent.", error);
  }
}

function recordConsentedVisitor(pagePath: string): void {
  const visitorId = getOrCreateVisitorId();
  if (visitorId) sendAnalyticsEvent("visitor_presence", pagePath, visitorId);
}

export function AnalyticsConsent() {
  const pathname = usePathname();
  const [consent, setConsent] = useState<"accepted" | "declined" | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const lastTrackedPath = useRef("");
  const lastGoogleTrackedPath = useRef("");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(consentKey);
      if (stored === "accepted" || stored === "declined") {
        if (stored === "accepted") {
          void fetch("/api/analytics/consent", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ consent: stored }),
          }).then((response) => {
            if (!response.ok) throw new Error("Analytics consent could not be renewed.");
            setConsent("accepted");
            setShowPrompt(false);
          }).catch((error: unknown) => {
            console.error("Unable to renew analytics consent.", error);
            try {
              localStorage.setItem(consentKey, "declined");
            } catch (storageError) {
              console.error("Unable to save declined analytics preference.", storageError);
            }
            clearVisitorId();
            setConsent("declined");
            setShowPrompt(false);
          });
        } else {
          clearVisitorId();
          setConsent(stored);
          setShowPrompt(false);
        }
      } else setShowPrompt(true);
    } catch (error) {
      console.error("Unable to read analytics consent.", error);
      setConsent("declined");
      setShowPrompt(false);
    }
  }, []);

  useEffect(() => {
    if (consent === "accepted" && !pathname?.startsWith("/admin")) {
      window.dataLayer = window.dataLayer || [];
      if (!window.gtag) {
        window.gtag = (...args) => window.dataLayer.push(args);
        window.gtag("js", new Date());
        window.gtag("config", googleAnalyticsId, { send_page_view: false });
      } else {
        window.gtag("consent", "update", { analytics_storage: "granted" });
      }

      if (!document.getElementById("google-analytics-script")) {
        const script = document.createElement("script");
        script.id = "google-analytics-script";
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${googleAnalyticsId}`;
        document.head.appendChild(script);
      }
    } else if (consent === "declined" && window.gtag) {
      window.gtag("consent", "update", { analytics_storage: "denied" });
    }
  }, [consent, pathname]);

  useEffect(() => {
    if (pathname && pathname !== lastTrackedPath.current && !pathname.startsWith("/admin")) {
      lastTrackedPath.current = pathname;
      recordAnonymousPageView(pathname);
    }
  }, [pathname]);

  useEffect(() => {
    if (consent === "accepted" && pathname && !pathname.startsWith("/admin")) {
      recordConsentedVisitor(pathname);
    }
  }, [consent, pathname]);

  useEffect(() => {
    if (pathname?.startsWith("/admin")) return;
    const trackContactClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      let eventType: "phone_click" | "whatsapp_click" | null = null;
      if (anchor.protocol === "tel:") eventType = "phone_click";
      else if (/^(?:wa\.me|(?:[\w-]+\.)*whatsapp\.com)$/i.test(anchor.hostname)) eventType = "whatsapp_click";
      if (eventType) sendAnalyticsEvent(eventType, window.location.pathname);
    };
    document.addEventListener("click", trackContactClick);
    return () => document.removeEventListener("click", trackContactClick);
  }, [pathname]);

  useEffect(() => {
    if (consent === "accepted" && pathname && pathname !== lastGoogleTrackedPath.current && !pathname.startsWith("/admin")) {
      lastGoogleTrackedPath.current = pathname;
      window.gtag?.("event", "page_view", { page_path: pathname });
    }
  }, [consent, pathname]);

  useEffect(() => {
    const openPrivacySettings = () => setShowPrompt(true);
    window.addEventListener("roar:open-privacy-settings", openPrivacySettings);
    const syncConsent = (event: StorageEvent) => {
      if (event.key !== consentKey) return;
      if (event.newValue === "accepted") {
        void fetch("/api/analytics/consent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ consent: "accepted" }),
        }).then((response) => {
          if (!response.ok) throw new Error("Analytics consent could not be renewed.");
          setConsent("accepted");
        }).catch((error: unknown) => {
          console.error("Unable to sync analytics consent.", error);
          try {
            localStorage.setItem(consentKey, "declined");
          } catch (storageError) {
            console.error("Unable to save declined analytics preference.", storageError);
          }
          clearVisitorId();
          setConsent("declined");
        });
      } else {
        clearVisitorId();
        setConsent("declined");
      }
    };
    window.addEventListener("storage", syncConsent);
    return () => {
      window.removeEventListener("roar:open-privacy-settings", openPrivacySettings);
      window.removeEventListener("storage", syncConsent);
    };
  }, []);

  const choose = async (value: "accepted" | "declined") => {
    try {
      localStorage.setItem(consentKey, value);
      if (value === "declined") clearVisitorId();
      const response = await fetch("/api/analytics/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: value }),
      });
      if (!response.ok) throw new Error("Analytics consent could not be saved.");
      setConsent(value);
      setShowPrompt(false);
    } catch (error) {
      console.error("Unable to save analytics consent.", error);
      setConsent("declined");
      try {
        localStorage.setItem(consentKey, "declined");
      } catch (storageError) {
        console.error("Unable to save declined analytics preference.", storageError);
      }
      clearVisitorId();
      setShowPrompt(false);
    }
  };

  if (pathname?.startsWith("/admin")) return null;

  return (
    <>
      {showPrompt && <aside aria-label="Cookie and privacy choices" className="privacy-consent">
        <div className="privacy-consent-copy">
          <p className="privacy-consent-eyebrow">Your privacy</p>
          <h2>Cookie preferences</h2>
          <p>We count public page views and phone/WhatsApp link clicks by page and time without attaching an IP address or visitor identifier to those records. These aggregate counts happen whether you accept or reject optional analytics. A keyed IP hash is used separately for short-term abuse rate limits. If you accept, we also use a random first-party browser ID to estimate unique browsers, Google Analytics, and appointment submissions in conversion totals. The browser ID is not a name or contact detail; counts are approximate and limited to browsers that accept analytics. Google may use cookies and process device and usage data. Advertising features are not enabled.</p>
        </div>
        <div className="privacy-consent-actions">
          <button type="button" onClick={() => void choose("declined")} className="privacy-consent-secondary">Reject optional</button>
          <button type="button" onClick={() => void choose("accepted")} className="privacy-consent-primary">Accept optional analytics</button>
        </div>
      </aside>}
    </>
  );
}
