import { randomBytes, timingSafeEqual } from "node:crypto";
import { AppError } from "./errors";

/**
 * The dashboard is local-only and holds Drive/YouTube refresh tokens, yet its
 * API routes previously trusted every caller: any website open in the same
 * browser could POST to http://localhost:3000/api/... (change the source
 * folder, disconnect an account, or publish a draft publicly), and the OAuth
 * callback accepted any authorization code with no `state`, so an attacker
 * could connect their own Google account (login CSRF).
 *
 * This module is the fail-closed check every API route runs first:
 * - the Host must be loopback or the configured APP_URL host, which also
 *   stops DNS-rebinding sites from reading status/history;
 * - Sec-Fetch-Site, when present, must be same-origin (or none);
 * - Origin (or Referer) must match the Host exactly;
 * - mutating requests must carry Origin/Referer proof at all.
 */
export type HeadersLike = {
  get(name: string): string | null;
};

function hostnameOfHostHeader(host: string): string {
  const trimmed = host.trim().toLowerCase();
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    return end === -1 ? trimmed : trimmed.slice(1, end);
  }
  return trimmed.split(":")[0];
}

function isLoopbackHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "::1" ||
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)
  );
}

function assertTrustedHost(host: string | null, appUrl: string | undefined, mutating: boolean): string {
  if (!host) {
    if (mutating) {
      throw new AppError("Request is missing a Host header.", 403, "UNTRUSTED_HOST");
    }
    return "";
  }

  const hostname = hostnameOfHostHeader(host);
  let appHostname = "";
  try {
    appHostname = appUrl ? new URL(appUrl).hostname.toLowerCase() : "";
  } catch {
    appHostname = "";
  }

  if (!isLoopbackHostname(hostname) && hostname !== appHostname) {
    throw new AppError("This dashboard only answers on localhost or its configured APP_URL host.", 403, "UNTRUSTED_HOST");
  }

  return host.trim().toLowerCase();
}

export function assertSameSiteRequest(
  headers: HeadersLike,
  options: { mutating: boolean; appUrl?: string }
): void {
  const host = assertTrustedHost(headers.get("host"), options.appUrl, options.mutating);

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new AppError("Cross-site requests to this dashboard are refused.", 403, "CROSS_SITE_REQUEST");
  }

  const origin = headers.get("origin");
  const referer = headers.get("referer");
  const proof = origin ?? referer;

  if (!proof) {
    if (options.mutating) {
      throw new AppError("Mutating requests must come from the dashboard itself.", 403, "CROSS_SITE_REQUEST");
    }
    return;
  }

  let proofHost: string;
  try {
    proofHost = new URL(proof).host.toLowerCase();
  } catch {
    throw new AppError("Cross-site requests to this dashboard are refused.", 403, "CROSS_SITE_REQUEST");
  }

  if (!host || proofHost !== host) {
    throw new AppError("Cross-site requests to this dashboard are refused.", 403, "CROSS_SITE_REQUEST");
  }
}

/** OAuth `state` helpers: one random, single-use value per provider flow. */
export function oauthStateCookieName(provider: string): string {
  return `oauth_state_${provider}`;
}

export function createOAuthState(): string {
  return randomBytes(32).toString("base64url");
}

export function verifyOAuthState(expected: string | null | undefined, actual: string | null | undefined): boolean {
  if (!expected || !actual) {
    return false;
  }
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}
