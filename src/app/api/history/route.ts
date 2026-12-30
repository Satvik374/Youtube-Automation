import { NextRequest, NextResponse } from "next/server";
import { assertSameSiteRequest } from "@/lib/request-guard";
import { getAppUrl } from "@/lib/config";
import { listRecentUploads } from "@/lib/db";
import { toErrorPayload } from "@/lib/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    assertSameSiteRequest(request.headers, { mutating: false, appUrl: getAppUrl() });
    return NextResponse.json({
      uploads: listRecentUploads(20)
    });
  } catch (error) {
    const payload = toErrorPayload(error);
    return NextResponse.json({ error: payload }, { status: payload.status });
  }
}
