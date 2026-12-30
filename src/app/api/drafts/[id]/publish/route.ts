import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorPayload } from "@/lib/errors";
import { publishDraft } from "@/lib/workflow";
import { getAppUrl } from "@/lib/config";
import { assertSameSiteRequest } from "@/lib/request-guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

const PublishInputSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  tags: z.array(z.string()).default([])
});

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    assertSameSiteRequest(request.headers, { mutating: true, appUrl: getAppUrl() });
    const { id } = await context.params;
    const draftId = Number(id);

    if (!Number.isInteger(draftId) || draftId <= 0) {
      return NextResponse.json(
        {
          error: {
            message: "Draft ID must be a positive number.",
            code: "INVALID_DRAFT_ID",
            status: 400
          }
        },
        { status: 400 }
      );
    }

    const input = PublishInputSchema.parse(await request.json());
    const upload = await publishDraft(draftId, input);

    return NextResponse.json({ upload });
  } catch (error) {
    const payload = toErrorPayload(error);
    return NextResponse.json({ error: payload }, { status: payload.status });
  }
}
