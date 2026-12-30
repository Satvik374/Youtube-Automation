import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSetting, setSetting } from "@/lib/db";
import { AppError, toErrorPayload } from "@/lib/errors";
import { parseDriveFolderId } from "@/lib/folder";
import { getAppUrl } from "@/lib/config";
import { assertSameSiteRequest } from "@/lib/request-guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SettingsInput = z.object({
  driveFolderInput: z.string().optional(),
  uploadedFolderInput: z.string().optional()
});

export async function GET(request: NextRequest) {
  try {
    assertSameSiteRequest(request.headers, { mutating: false, appUrl: getAppUrl() });
    return NextResponse.json({
      driveFolderId: getSetting("drive_folder_id"),
      uploadedFolderId: getSetting("uploaded_folder_id")
    });
  } catch (error) {
    const payload = toErrorPayload(error);
    return NextResponse.json({ error: payload }, { status: payload.status });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameSiteRequest(request.headers, { mutating: true, appUrl: getAppUrl() });
    const input = SettingsInput.parse(await request.json());
    const hasDriveFolderInput = Boolean(input.driveFolderInput?.trim());
    const hasUploadedFolderInput = Boolean(input.uploadedFolderInput?.trim());

    if (!hasDriveFolderInput && !hasUploadedFolderInput) {
      throw new AppError("Enter at least one Google Drive folder URL or ID.", 400, "FOLDER_INPUT_REQUIRED");
    }

    let driveFolderId = getSetting("drive_folder_id");
    let uploadedFolderId = getSetting("uploaded_folder_id");

    if (hasDriveFolderInput && input.driveFolderInput) {
      driveFolderId = parseDriveFolderId(input.driveFolderInput);
      setSetting("drive_folder_id", driveFolderId);
    }

    if (hasUploadedFolderInput && input.uploadedFolderInput) {
      uploadedFolderId = parseDriveFolderId(input.uploadedFolderInput);
      setSetting("uploaded_folder_id", uploadedFolderId);
    }

    return NextResponse.json({ driveFolderId, uploadedFolderId });
  } catch (error) {
    const payload = toErrorPayload(error);
    return NextResponse.json({ error: payload }, { status: payload.status });
  }
}
