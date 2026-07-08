import { NextResponse } from "next/server";
import { getSetupStatus } from "@/lib/config";
import { getConnection, getSetting, listRecentUploads } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const drive = getConnection("drive");
  const youtube = getConnection("youtube");

  return NextResponse.json({
    setup: getSetupStatus(),
    driveConnected: Boolean(drive),
    youtubeConnected: Boolean(youtube),
    driveAccountEmail: drive?.accountEmail ?? "",
    youtubeAccountEmail: youtube?.accountEmail ?? "",
    driveFolderId: getSetting("drive_folder_id"),
    recentUploads: listRecentUploads(10)
  });
}
