import { NextResponse } from "next/server";
import { getSetupStatus } from "@/lib/config";
import { getConnection, getSetting, listRecentUploads } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function hasScope(scope: string | null | undefined, requiredScope: string): boolean {
  return Boolean(scope?.split(/\s+/).includes(requiredScope));
}

export async function GET() {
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
}
