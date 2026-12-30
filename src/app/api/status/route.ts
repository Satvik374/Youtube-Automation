import { NextRequest, NextResponse } from "next/server";
import { assertSameSiteRequest } from "@/lib/request-guard";
import { getAppUrl, getSetupStatus } from "@/lib/config";
import { getConnection, getSetting, listRecentUploads } from "@/lib/db";
import { toErrorPayload } from "@/lib/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function hasScope(scope: string | null | undefined, requiredScope: string): boolean {
  return Boolean(scope?.split(/\s+/).includes(requiredScope));
}

export async function GET(request: NextRequest) {
  try {
    assertSameSiteRequest(request.headers, { mutating: false, appUrl: getAppUrl() });
    const drive = getConnection("drive");
    const youtube = getConnection("youtube");
    const driveHasWriteScope = hasScope(drive?.scope, "https://www.googleapis.com/auth/drive");

    return NextResponse.json({
      setup: getSetupStatus(),
      driveConnected: Boolean(drive),
      driveHasWriteScope,
      youtubeConnected: Boolean(youtube),
      driveAccountEmail: drive?.accountEmail ?? "",
      youtubeAccountEmail: youtube?.accountEmail ?? "",
      driveFolderId: getSetting("drive_folder_id"),
      uploadedFolderId: getSetting("uploaded_folder_id"),
      recentUploads: listRecentUploads(10)
    });
  } catch (error) {
    const payload = toErrorPayload(error);
    return NextResponse.json({ error: payload }, { status: payload.status });
  }
}
