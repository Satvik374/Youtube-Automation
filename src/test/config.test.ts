import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getEvomapConfig, getGoogleConfig } from "../lib/config";

describe("provider configuration", () => {
  it("allows Google OAuth config without Evomap credentials", () => {
    const config = getGoogleConfig({
      GOOGLE_CLIENT_ID: "client-id",
      GOOGLE_CLIENT_SECRET: "client-secret",
      APP_URL: "http://localhost:3000"
    });

    assert.equal(config.googleClientId, "client-id");
    assert.equal(config.googleClientSecret, "client-secret");
  });

  it("requires Evomap API key only for Evomap config", () => {
    assert.throws(
      () =>
        getEvomapConfig({
          GOOGLE_CLIENT_ID: "client-id",
          GOOGLE_CLIENT_SECRET: "client-secret"
        }),
      /EVOMAP_API_KEY/
    );
  });
});
