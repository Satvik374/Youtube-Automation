import { NextRequest, NextResponse } from "next/server";
import { getAppUrl } from "@/lib/config";
import { toErrorPayload } from "@/lib/errors";
import { exchangeCodeForConnection, parseAuthProvider } from "@/lib/oauth";
import { oauthStateCookieName, verifyOAuthState } from "@/lib/request-guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    provider: string;
  }>;
};

function redirectHome(params: Record<string, string>): NextResponse {
  const url = new URL("/", getAppUrl());
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const oauthError = request.nextUrl.searchParams.get("error");
    if (oauthError) {
      return redirectHome({ error: `Google authorization failed: ${oauthError}` });
    }

    const code = request.nextUrl.searchParams.get("code");
    if (!code) {
      return redirectHome({ error: "Google authorization did not include a code." });
    }

    const { provider: rawProvider } = await context.params;
    const provider = parseAuthProvider(rawProvider);

    const expectedState = request.cookies.get(oauthStateCookieName(provider))?.value;
    if (!verifyOAuthState(expectedState, request.nextUrl.searchParams.get("state"))) {
      const response = redirectHome({ error: "Google authorization state did not match. Start the connection again from the dashboard." });
      response.cookies.delete(oauthStateCookieName(provider));
      return response;
    }

    await exchangeCodeForConnection(provider, code);

    const response = redirectHome({ connected: provider });
    response.cookies.delete(oauthStateCookieName(provider));
    return response;
  } catch (error) {
    const payload = toErrorPayload(error);
    return redirectHome({ error: payload.message });
  }
}
