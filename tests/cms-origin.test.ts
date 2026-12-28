import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCmsSameOriginRequest } from "../lib/cms-origin";

describe("CMS same-origin validation", () => {
  it("accepts a public origin forwarded through the HTTPS reverse proxy", () => {
    const request = new Request("http://127.0.0.1:3000/api/analytics", {
      headers: {
        origin: "https://roarwellness.org",
        host: "127.0.0.1:3000",
        "x-forwarded-host": "roarwellness.org",
        "x-forwarded-proto": "https",
      },
    });

    assert.equal(isCmsSameOriginRequest(request), true);
  });

  it("rejects a mismatched forwarded host or protocol", () => {
    const hostMismatch = new Request("http://127.0.0.1:3000/api/analytics", {
      headers: {
        origin: "https://attacker.example",
        "x-forwarded-host": "roarwellness.org",
        "x-forwarded-proto": "https",
      },
    });
    const protocolMismatch = new Request("http://example.test/api/analytics", {
      headers: {
        origin: "https://example.test",
        host: "example.test",
        "x-forwarded-proto": "http",
      },
    });

    assert.equal(isCmsSameOriginRequest(hostMismatch), false);
    assert.equal(isCmsSameOriginRequest(protocolMismatch), false);
  });

  it("rejects missing and malformed origins", () => {
    assert.equal(isCmsSameOriginRequest(new Request("https://example.test/api/analytics")), false);
    assert.equal(isCmsSameOriginRequest(new Request("https://example.test/api/analytics", {
      headers: { origin: "null" },
    })), false);
  });
});
