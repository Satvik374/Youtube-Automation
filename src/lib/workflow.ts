import {
  createUploadDraft as createUploadDraftRecord,
  getConnection,
  getSetting,
  getUploadedDriveFileIds as getUploadedDriveFileIdsRecord,
  type CreateUploadDraftInput,
  type Provider,
  type UploadDraftRow
} from "./db";
import { AppError } from "./errors";
import { generateMetadataFromEvomap } from "./evomap";
import { listDriveVideos, selectRandomUnusedVideo, type DriveVideoFile } from "./google-drive";
import type { GeneratedMetadata } from "./metadata";

export type DraftWorkflowDependencies = {
  hasConnection: (provider: Provider) => boolean;
  getDriveFolderId: () => string;
  getUploadedDriveFileIds: () => Set<string>;
  listDriveVideos: (folderId: string) => Promise<DriveVideoFile[]>;
  generateMetadata: (fileName: string) => Promise<GeneratedMetadata>;
  saveDraft: (input: CreateUploadDraftInput) => UploadDraftRow;
  random?: () => number;
};

function defaultDraftWorkflowDependencies(): DraftWorkflowDependencies {
  return {
    hasConnection: (provider) => Boolean(getConnection(provider)),
    getDriveFolderId: () => getSetting("drive_folder_id"),
    getUploadedDriveFileIds: getUploadedDriveFileIdsRecord,
    listDriveVideos,
    generateMetadata: generateMetadataFromEvomap,
    saveDraft: createUploadDraftRecord,
    random: Math.random
  };
}

export async function createUploadDraft(
  dependencies: DraftWorkflowDependencies = defaultDraftWorkflowDependencies()
): Promise<UploadDraftRow> {
  if (!dependencies.hasConnection("drive")) {
    throw new AppError("Google Drive is not connected.", 401, "DRIVE_NOT_CONNECTED");
  }

  if (!dependencies.hasConnection("youtube")) {
    throw new AppError("YouTube is not connected.", 401, "YOUTUBE_NOT_CONNECTED");
  }

  const driveFolderId = dependencies.getDriveFolderId().trim();
  if (!driveFolderId) {
    throw new AppError("Drive folder is not configured.", 400, "DRIVE_FOLDER_MISSING");
  }

  const files = await dependencies.listDriveVideos(driveFolderId);
  const selected = selectRandomUnusedVideo(files, dependencies.getUploadedDriveFileIds(), dependencies.random ?? Math.random);

  if (!selected) {
    throw new AppError("No unused videos are available in this Drive folder.", 409, "NO_UNUSED_VIDEOS");
  }

  const metadata = await dependencies.generateMetadata(selected.name);

  return dependencies.saveDraft({
    driveFileId: selected.id,
    driveFileName: selected.name,
    driveMimeType: selected.mimeType ?? null,
    driveSize: selected.size ?? null,
    metadata
  });
}
