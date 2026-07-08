import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSetting, setSetting } from "@/lib/db";
import { toErrorPayload } from "@/lib/errors";
import { parseDriveFolderId } from "@/lib/folder";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SettingsInput = z.object({
  driveFolderInput: z.string().min(1)
});

export async function GET() {
  return NextResponse.json({
    driveFolderId: getSetting("drive_folder_id")
  });
}

export async function POST(request: NextRequest) {
  try {
    const input = SettingsInput.parse(await request.json());
    const driveFolderId = parseDriveFolderId(input.driveFolderInput);
    setSetting("drive_folder_id", driveFolderId);

    return NextResponse.json({ driveFolderId });
  } catch (error) {
    const payload = toErrorPayload(error);
    return NextResponse.json({ error: payload }, { status: payload.status });
  }
}
