import { NextResponse } from "next/server";
import { listRecentUploads } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    uploads: listRecentUploads(20)
  });
}
