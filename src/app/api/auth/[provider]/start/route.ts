import { NextRequest, NextResponse } from "next/server";
import { getAppUrl } from "@/lib/config";
import { toErrorPayload } from "@/lib/errors";
import { getAuthorizationUrl, parseAuthProvider } from "@/lib/oauth";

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

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { provider: rawProvider } = await context.params;
    const provider = parseAuthProvider(rawProvider);
    return NextResponse.redirect(getAuthorizationUrl(provider));
  } catch (error) {
    const payload = toErrorPayload(error);
    return redirectHome({ error: payload.message });
  }
}
