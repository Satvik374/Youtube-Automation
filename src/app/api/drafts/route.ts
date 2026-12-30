import { NextRequest, NextResponse } from "next/server";
import { getAppUrl } from "@/lib/config";
import { assertSameSiteRequest } from "@/lib/request-guard";
import { toErrorPayload } from "@/lib/errors";
import { createUploadDraft } from "@/lib/workflow";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    assertSameSiteRequest(request.headers, { mutating: true, appUrl: getAppUrl() });
    const draft = await createUploadDraft();
    return NextResponse.json({ draft });
  } catch (error) {
    const payload = toErrorPayload(error);
    return NextResponse.json({ error: payload }, { status: payload.status });
  }
}
