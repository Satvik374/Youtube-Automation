import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertSameSiteRequest,
  createOAuthState,
  oauthStateCookieName,
  verifyOAuthState
} from "../lib/request-guard";

const APP_URL = "http://localhost:3000";

function headers(values: Record<string, string>): Headers {
  return new Headers(values);
}

describe("same-site request guard", () => {
  it("allows a dashboard mutation with matching Origin", () => {
    assert.doesNotThrow(() =>
      assertSameSiteRequest(
        headers({ host: "localhost:3000", origin: "http://localhost:3000", "sec-fetch-site": "same-origin" }),
        { mutating: true, appUrl: APP_URL }
      )
    );
  });

  it("refuses a cross-site mutation aimed at localhost", () => {
    assert.throws(
      () =>
        assertSameSiteRequest(
          headers({ host: "localhost:3000", origin: "https://evil.example", "sec-fetch-site": "cross-site" }),
          { mutating: true, appUrl: APP_URL }
        ),
      /Cross-site/
    );
  });

  it("refuses a same-site (subdomain) mutation and a mismatched port", () => {
    assert.throws(
      () =>
        assertSameSiteRequest(
          headers({ host: "localhost:3000", origin: "http://localhost:3000", "sec-fetch-site": "same-site" }),
          { mutating: true, appUrl: APP_URL }
        ),
      /Cross-site/
    );
    assert.throws(
      () =>
        assertSameSiteRequest(headers({ host: "localhost:3000", origin: "http://localhost:9999" }), {
          mutating: true,
          appUrl: APP_URL
        }),
      /Cross-site/
    );
  });

  it("refuses mutations with no Origin or Referer proof", () => {
    assert.throws(
      () => assertSameSiteRequest(headers({ host: "localhost:3000" }), { mutating: true, appUrl: APP_URL }),
      /dashboard itself/
    );
  });

  it("refuses untrusted Host values (DNS rebinding) even for reads", () => {
    assert.throws(
      () =>
        assertSameSiteRequest(headers({ host: "evil.example", origin: "http://evil.example" }), {
          mutating: false,
          appUrl: APP_URL
        }),
      /only answers on localhost/
    );
  });

  it("allows loopback reads and the configured APP_URL host", () => {
    assert.doesNotThrow(() =>
      assertSameSiteRequest(headers({ host: "127.0.0.1:3000" }), { mutating: false, appUrl: APP_URL })
    );
    assert.doesNotThrow(() =>
      assertSameSiteRequest(headers({ host: "dash.example.com", origin: "https://dash.example.com" }), {
        mutating: true,
        appUrl: "https://dash.example.com"
      })
    );
  });
});

describe("OAuth state", () => {
  it("creates distinct high-entropy states and verifies timing-safely", () => {
    const first = createOAuthState();
    const second = createOAuthState();
    assert.notEqual(first, second);
    assert.ok(first.length >= 32);
    assert.equal(verifyOAuthState(first, first), true);
    assert.equal(verifyOAuthState(first, second), false);
    assert.equal(verifyOAuthState(first, null), false);
    assert.equal(verifyOAuthState(null, first), false);
    assert.equal(verifyOAuthState(first, `${first}x`), false);
  });

  it("names one cookie per provider", () => {
    assert.equal(oauthStateCookieName("drive"), "oauth_state_drive");
    assert.equal(oauthStateCookieName("youtube"), "oauth_state_youtube");
  });
});
