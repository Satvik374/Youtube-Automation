import { NextRequest, NextResponse } from "next/server";
import { toErrorPayload } from "@/lib/errors";
import { disconnectProvider, parseAuthProvider } from "@/lib/oauth";
import { getAppUrl } from "@/lib/config";
import { assertSameSiteRequest } from "@/lib/request-guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    provider: string;
  }>;
};

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    assertSameSiteRequest(request.headers, { mutating: true, appUrl: getAppUrl() });
    const { provider: rawProvider } = await context.params;
    const provider = parseAuthProvider(rawProvider);
    await disconnectProvider(provider);

    return NextResponse.json({ disconnected: provider });
  } catch (error) {
    const payload = toErrorPayload(error);
    return NextResponse.json({ error: payload }, { status: payload.status });
  }
}
