import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getCmsAnalyticsVisitorEventId } from "../lib/cms-analytics-visitor";

describe("CMS analytics visitor identifiers", () => {
  it("creates a stable pseudonymous UUID without returning the browser identifier", () => {
    const visitorId = "724c8b7b-43dc-4ad6-a1de-23794a4ce160";
    const secret = "a".repeat(32);
    const eventId = getCmsAnalyticsVisitorEventId(visitorId, secret);

    assert.match(eventId, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.equal(getCmsAnalyticsVisitorEventId(visitorId, secret), eventId);
    assert.notEqual(eventId, visitorId);
  });

  it("uses the server secret to prevent cross-deployment correlation", () => {
    const visitorId = "724c8b7b-43dc-4ad6-a1de-23794a4ce160";

    assert.notEqual(
      getCmsAnalyticsVisitorEventId(visitorId, "a".repeat(32)),
      getCmsAnalyticsVisitorEventId(visitorId, "b".repeat(32)),
    );
  });
});
