import type { Readable } from "node:stream";
import {
  createUploadDraft as createUploadDraftRecord,
  insertUploadHistory,
  getConnection,
  getSetting,
  getUploadDraft,
  getUploadedDriveFileIds as getUploadedDriveFileIdsRecord,
  markDraftFailed,
  markDraftPublished,
  type CreateUploadHistoryInput,
  type CreateUploadDraftInput,
  type Provider,
  type UploadDraftRow,
  type UploadHistoryRow
} from "./db";
import { AppError } from "./errors";
import { generateMetadataFromEvomap } from "./evomap";
import { downloadDriveFile, listDriveVideos, selectRandomUnusedVideo, type DriveVideoFile } from "./google-drive";
import type { GeneratedMetadata } from "./metadata";
import { uploadPublicVideoToYoutube, type YouTubeUploadResult } from "./youtube";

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

export type PublishInput = {
  title: string;
  description: string;
  tags: string[];
};

export type PublishWorkflowDependencies = {
  getDraft: (draftId: number) => UploadDraftRow | null;
  downloadDriveFile: (fileId: string) => Promise<Readable>;
  uploadToYoutube: (input: PublishInput & { media: Readable; draft: UploadDraftRow }) => Promise<YouTubeUploadResult>;
  markDraftPublished: (draftId: number, youtubeVideoId: string) => void;
  markDraftFailed: (draftId: number, message: string) => void;
  recordHistory: (input: CreateUploadHistoryInput) => UploadHistoryRow;
};

function defaultPublishWorkflowDependencies(): PublishWorkflowDependencies {
  return {
    getDraft: getUploadDraft,
    downloadDriveFile,
    uploadToYoutube: ({ media, title, description, tags }) =>
      uploadPublicVideoToYoutube({
        media,
        title,
        description,
        tags
      }),
    markDraftPublished,
    markDraftFailed,
    recordHistory: insertUploadHistory
  };
}

function cleanPublishInput(input: PublishInput): PublishInput {
  const title = input.title.trim();
  const description = input.description.trim();
  const tags = input.tags.map((tag) => tag.trim()).filter(Boolean).slice(0, 15);

  if (!title) {
    throw new AppError("Title is required before publishing.", 400, "TITLE_REQUIRED");
  }

  if (!description) {
    throw new AppError("Description is required before publishing.", 400, "DESCRIPTION_REQUIRED");
  }

  return {
    title,
    description,
    tags
  };
}

export async function publishDraft(
  draftId: number,
  input: PublishInput,
  dependencies: PublishWorkflowDependencies = defaultPublishWorkflowDependencies()
): Promise<UploadHistoryRow> {
  const draft = dependencies.getDraft(draftId);

  if (!draft) {
    throw new AppError("Draft not found.", 404, "DRAFT_NOT_FOUND");
  }

  if (draft.status === "published") {
    throw new AppError("This draft is already published.", 409, "DRAFT_ALREADY_PUBLISHED");
  }

  const metadata = cleanPublishInput(input);

  try {
    const media = await dependencies.downloadDriveFile(draft.driveFileId);
    const youtubeUpload = await dependencies.uploadToYoutube({
      ...metadata,
      media,
      draft
    });
    const history = dependencies.recordHistory({
      driveFileId: draft.driveFileId,
      driveFileName: draft.driveFileName,
      youtubeVideoId: youtubeUpload.videoId,
      finalTitle: metadata.title,
      publishedUrl: youtubeUpload.url
    });

    dependencies.markDraftPublished(draft.id, youtubeUpload.videoId);
    return history;
  } catch (error) {
    dependencies.markDraftFailed(draft.id, error instanceof Error ? error.message : "Publish failed.");
    throw error;
  }
}
