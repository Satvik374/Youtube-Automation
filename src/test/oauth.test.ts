import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getProviderConfig, parseAuthProvider } from "../lib/oauth";

describe("OAuth provider configuration", () => {
  it("uses separate Drive and YouTube callback paths", () => {
    assert.equal(getProviderConfig("drive").callbackPath, "/api/auth/drive/callback");
    assert.equal(getProviderConfig("youtube").callbackPath, "/api/auth/youtube/callback");
  });

  it("uses write-capable Drive and upload YouTube scopes", () => {
    assert.ok(getProviderConfig("drive").scopes.includes("https://www.googleapis.com/auth/drive"));
    assert.ok(!getProviderConfig("drive").scopes.includes("https://www.googleapis.com/auth/drive.readonly"));
    assert.ok(getProviderConfig("youtube").scopes.includes("https://www.googleapis.com/auth/youtube.upload"));
  });

  it("rejects unknown providers", () => {
    assert.throws(() => parseAuthProvider("photos"), /Unsupported Google provider/);
  });
});
