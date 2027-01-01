import type { Readable } from "node:stream";
import {
  claimDraftForPublish,
  createUploadDraft as createUploadDraftRecord,
  insertUploadHistory,
  getConnection,
  getSetting,
  getUploadDraft,
  getUploadedDriveFileIds as getUploadedDriveFileIdsRecord,
  markDraftFailed,
  markDraftPublished,
  releaseDraftPublishClaim,
  renewDraftPublishClaim,
  type CreateUploadHistoryInput,
  type CreateUploadDraftInput,
  type Provider,
  type UploadDraftRow,
  type UploadHistoryRow
} from "./db";
import { AppError } from "./errors";
import { generateMetadataFromEvomap } from "./evomap";
import {
  copyDriveFileToFolder,
  downloadDriveFile,
  listDriveVideos,
  selectRandomUnusedVideo,
  type DriveVideoFile
} from "./google-drive";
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
  getUploadedFolderId: () => string;
  downloadDriveFile: (fileId: string) => Promise<Readable>;
  uploadToYoutube: (input: PublishInput & { media: Readable; draft: UploadDraftRow }) => Promise<YouTubeUploadResult>;
  copyUploadedDriveFile: (fileId: string, folderId: string, fileName: string) => Promise<string>;
  markDraftPublished: (draftId: number, youtubeVideoId: string, claimToken?: string) => void;
  markDraftFailed: (draftId: number, message: string, claimToken?: string) => void;
  recordHistory: (input: CreateUploadHistoryInput) => UploadHistoryRow;
  claimDraftForPublish: (draftId: number) => string | null;
  renewDraftPublishClaim: (draftId: number, token: string) => boolean;
  releaseDraftPublishClaim: (draftId: number, token: string) => void;
  isDriveFileAlreadyPublished: (driveFileId: string) => boolean;
};

function defaultPublishWorkflowDependencies(): PublishWorkflowDependencies {
  return {
    getDraft: getUploadDraft,
    getUploadedFolderId: () => getSetting("uploaded_folder_id"),
    downloadDriveFile,
    uploadToYoutube: ({ media, title, description, tags }) =>
      uploadPublicVideoToYoutube({
        media,
        title,
        description,
        tags
      }),
    copyUploadedDriveFile: copyDriveFileToFolder,
    markDraftPublished,
    markDraftFailed,
    recordHistory: insertUploadHistory,
    claimDraftForPublish,
    renewDraftPublishClaim,
    releaseDraftPublishClaim,
    isDriveFileAlreadyPublished: (driveFileId) => getUploadedDriveFileIdsRecord().has(driveFileId)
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

type PublishProvider = "drive" | "youtube";

const PUBLISH_PROVIDER_LABELS: Record<PublishProvider, string> = {
  drive: "Google Drive",
  youtube: "YouTube"
};

function serializeErrorPart(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (value === null || value === undefined) {
    return "";
  }

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function errorSearchText(error: unknown): string {
  const errorLike = error as {
    code?: unknown;
    message?: unknown;
    response?: {
      data?: unknown;
    };
    errors?: unknown;
  };

  return [
    errorLike.code,
    errorLike.message,
    errorLike.response?.data,
    errorLike.errors
  ]
    .map(serializeErrorPart)
    .join(" ")
    .toLowerCase();
}

function normalizeProviderError(provider: PublishProvider, error: unknown): unknown {
  if (error instanceof AppError) {
    return error;
  }

  if (errorSearchText(error).includes("invalid_grant")) {
    const label = PUBLISH_PROVIDER_LABELS[provider];
    return new AppError(
      `${label} authorization expired or was revoked. Disconnect and reconnect ${label}, then retry.`,
      401,
      `${provider.toUpperCase()}_AUTH_INVALID`
    );
  }

  return error;
}

async function runProviderStep<T>(provider: PublishProvider, step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (error) {
    throw normalizeProviderError(provider, error);
  }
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

  // A second draft for the same Drive file must not upload it again just because
  // this draft itself is still pending.
  if (dependencies.isDriveFileAlreadyPublished(draft.driveFileId)) {
    throw new AppError("This video is already published.", 409, "VIDEO_ALREADY_PUBLISHED");
  }

  const metadata = cleanPublishInput(input);
  const uploadedFolderId = dependencies.getUploadedFolderId().trim();

  if (!uploadedFolderId) {
    throw new AppError("Uploaded Shorts folder is not configured.", 400, "UPLOADED_FOLDER_MISSING");
  }

  // Claim after validation so a fixable input/config error does not burn the
  // lease. From here exactly one publisher holds this draft: a double-click, a
  // second tab, or a retried request gets a 409 instead of a duplicate public
  // upload.
  const claimToken = dependencies.claimDraftForPublish(draft.id);
  if (!claimToken) {
    throw new AppError(
      "This draft is already being published. Wait for that publish to finish before retrying.",
      409,
      "DRAFT_PUBLISH_IN_PROGRESS"
    );
  }

  // Keep the lease alive for slow uploads; it only expires if this process dies.
  // A renewal that reports false means the lease was already reclaimed by
  // another publisher: this one is stale, and its failure path must write
  // nothing to the row (a late markDraftFailed would clear the new owner's
  // claim and reopen the draft to a third, duplicate upload).
  let claimLost = false;
  const renewTimer = setInterval(() => {
    try {
      if (!dependencies.renewDraftPublishClaim(draft.id, claimToken)) {
        claimLost = true;
      }
    } catch {
      // A renewal error only matters if the lease then expires mid-upload;
      // the token-scoped writes below still cannot touch a reclaimer's row.
    }
  }, 5 * 60 * 1000);
  renewTimer.unref?.();

  try {
    let youtubeUpload: YouTubeUploadResult;

    try {
      const media = await runProviderStep("drive", () => dependencies.downloadDriveFile(draft.driveFileId));
      youtubeUpload = await runProviderStep("youtube", () =>
        dependencies.uploadToYoutube({
          ...metadata,
          media,
          draft
        })
      );
    } catch (error) {
      if (!claimLost) {
        dependencies.markDraftFailed(draft.id, error instanceof Error ? error.message : "Publish failed.", claimToken);
      }
      dependencies.releaseDraftPublishClaim(draft.id, claimToken);
      throw error;
    }

    // The video is public on YouTube now. A Drive copy failure must not mark the draft
    // as failed: the draft would stay retryable and the retry would upload the same
    // video publicly a second time. Record the upload with no copied file id instead.
    let copiedDriveFileId: string | null = null;
    try {
      copiedDriveFileId = await runProviderStep("drive", () =>
        dependencies.copyUploadedDriveFile(draft.driveFileId, uploadedFolderId, draft.driveFileName)
      );
    } catch {
      copiedDriveFileId = null;
    }

    try {
      const history = dependencies.recordHistory({
        driveFileId: draft.driveFileId,
        driveFileName: draft.driveFileName,
        copiedDriveFileId,
        youtubeVideoId: youtubeUpload.videoId,
        finalTitle: metadata.title,
        publishedUrl: youtubeUpload.url
      });

      dependencies.markDraftPublished(draft.id, youtubeUpload.videoId, claimToken);
      return history;
    } catch (error) {
      // The upload succeeded, so stop the draft from being retried even if saving failed.
      dependencies.markDraftPublished(draft.id, youtubeUpload.videoId, claimToken);
      throw error;
    }
  } finally {
    clearInterval(renewTimer);
  }
}
