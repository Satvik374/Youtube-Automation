import type { Readable } from "node:stream";
import { google } from "googleapis";
import { AppError } from "./errors";
import { getAuthorizedOAuthClient } from "./oauth";

export type DriveVideoFile = {
  id: string;
  name: string;
  mimeType?: string | null;
  size?: string | null;
};

const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".m4v", ".webm", ".mpeg", ".mpg", ".avi", ".mkv"]);

function hasVideoExtension(fileName: string): boolean {
  const lowerName = fileName.toLowerCase();
  return [...VIDEO_EXTENSIONS].some((extension) => lowerName.endsWith(extension));
}

export function isDriveVideoFile(file: DriveVideoFile): boolean {
  return Boolean(file.id && file.name && (file.mimeType?.startsWith("video/") || hasVideoExtension(file.name)));
}

export function selectRandomUnusedVideo(
  files: DriveVideoFile[],
  uploadedIds: Set<string>,
  random: () => number = Math.random
): DriveVideoFile | null {
  const available = files.filter((file) => isDriveVideoFile(file) && !uploadedIds.has(file.id));

  if (available.length === 0) {
    return null;
  }

  const index = Math.min(Math.floor(random() * available.length), available.length - 1);
  return available[index];
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export async function listDriveVideos(folderId: string): Promise<DriveVideoFile[]> {
  const drive = google.drive({
    version: "v3",
    auth: getAuthorizedOAuthClient("drive")
  });
  const files: DriveVideoFile[] = [];
  let pageToken: string | undefined;

  do {
    const response = await drive.files.list({
      q: `'${escapeDriveQueryValue(folderId)}' in parents and trashed = false and mimeType contains 'video/'`,
      fields: "nextPageToken, files(id, name, mimeType, size)",
      pageSize: 1000,
      pageToken
    });

    for (const file of response.data.files ?? []) {
      if (file.id && file.name) {
        files.push({
          id: file.id,
          name: file.name,
          mimeType: file.mimeType,
          size: file.size
        });
      }
    }

    pageToken = response.data.nextPageToken ?? undefined;
  } while (pageToken);

  if (files.length === 0) {
    throw new AppError("No video files were found in the configured Drive folder.", 404, "DRIVE_FOLDER_EMPTY");
  }

  return files;
}

export async function downloadDriveFile(fileId: string): Promise<Readable> {
  const drive = google.drive({
    version: "v3",
    auth: getAuthorizedOAuthClient("drive")
  });

  const response = await drive.files.get(
    {
      fileId,
      alt: "media"
    },
    {
      responseType: "stream"
    }
  );

  return response.data as Readable;
}

export async function copyDriveFileToFolder(fileId: string, folderId: string, fileName: string): Promise<string> {
  const drive = google.drive({
    version: "v3",
    auth: getAuthorizedOAuthClient("drive")
  });

  const response = await drive.files.copy({
    fileId,
    fields: "id",
    requestBody: {
      name: fileName,
      parents: [folderId]
    }
  });

  if (!response.data.id) {
    throw new AppError("Google Drive did not return a copied file ID.", 502, "DRIVE_COPY_MISSING_ID");
  }

  return response.data.id;
}
