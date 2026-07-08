import { NextResponse } from "next/server";
import { toErrorPayload } from "@/lib/errors";
import { createUploadDraft } from "@/lib/workflow";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  try {
    const draft = await createUploadDraft();
    return NextResponse.json({ draft });
  } catch (error) {
    const payload = toErrorPayload(error);
    return NextResponse.json({ error: payload }, { status: payload.status });
  }
}
