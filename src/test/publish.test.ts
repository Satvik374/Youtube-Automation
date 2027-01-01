import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { describe, it } from "node:test";
import {
  publishDraft,
  type PublishInput,
  type PublishWorkflowDependencies
} from "../lib/workflow";
import type { UploadDraftRow } from "../lib/db";
import { AppError } from "../lib/errors";

const draft: UploadDraftRow = {
  id: 12,
  driveFileId: "drive-video-1",
  driveFileName: "public-short.mp4",
  driveMimeType: "video/mp4",
  driveSize: "123",
  title: "Original Title",
  description: "Original description",
  tags: ["shorts"],
  status: "pending",
  youtubeVideoId: null,
  errorMessage: null,
  publishClaimedAt: null,
  createdAt: "2026-07-08 10:00:00",
  updatedAt: "2026-07-08 10:00:00"
};

const input: PublishInput = {
  title: "Edited Public Title",
  description: "Edited public description",
  tags: ["shorts", "edited"]
};

function makeDeps(overrides: Partial<PublishWorkflowDependencies> = {}): PublishWorkflowDependencies {
  return {
    getDraft: () => draft,
    downloadDriveFile: async () => Readable.from(["video"]),
    uploadToYoutube: async () => ({
      videoId: "yt-123",
      url: "https://www.youtube.com/watch?v=yt-123"
    }),
    getUploadedFolderId: () => "uploaded-folder-id",
    copyUploadedDriveFile: async () => "copied-drive-file-id",
    markDraftPublished: () => undefined,
    markDraftFailed: () => undefined,
    claimDraftForPublish: () => "claim-token",
    renewDraftPublishClaim: () => true,
    releaseDraftPublishClaim: () => undefined,
    isDriveFileAlreadyPublished: () => false,
    recordHistory: (historyInput) => ({
      id: 4,
      driveFileId: historyInput.driveFileId,
      driveFileName: historyInput.driveFileName,
      copiedDriveFileId: historyInput.copiedDriveFileId,
      youtubeVideoId: historyInput.youtubeVideoId,
      finalTitle: historyInput.finalTitle,
      publishedUrl: historyInput.publishedUrl,
      publishedAt: "2026-07-08 11:00:00"
    }),
    ...overrides
  };
}

describe("publishDraft", () => {
  it("rejects when the draft does not exist", async () => {
    await assert.rejects(() => publishDraft(99, input, makeDeps({ getDraft: () => null })), /Draft not found/);
  });

  it("rejects when the draft is already published", async () => {
    await assert.rejects(
      () =>
        publishDraft(
          12,
          input,
          makeDeps({
            getDraft: () => ({ ...draft, status: "published", youtubeVideoId: "existing" })
          })
        ),
      /already published/
    );
  });

  it("rejects before uploading when the uploaded folder is not configured", async () => {
    let uploadAttempted = false;

    await assert.rejects(
      () =>
        publishDraft(
          12,
          input,
          makeDeps({
            getUploadedFolderId: () => "",
            uploadToYoutube: async () => {
              uploadAttempted = true;
              return {
                videoId: "yt-123",
                url: "https://www.youtube.com/watch?v=yt-123"
              };
            }
          })
        ),
      /Uploaded Shorts folder/
    );

    assert.equal(uploadAttempted, false);
  });

  it("writes history and marks the draft as published after upload", async () => {
    let markedVideoId = "";
    let recordedTitle = "";
    let copiedToFolder = "";

    const upload = await publishDraft(
      12,
      input,
      makeDeps({
        copyUploadedDriveFile: async (_fileId, folderId) => {
          copiedToFolder = folderId;
          return "copied-after-upload";
        },
        markDraftPublished: (_draftId, youtubeVideoId) => {
          markedVideoId = youtubeVideoId;
        },
        recordHistory: (historyInput) => {
          recordedTitle = historyInput.finalTitle;
          return {
            id: 5,
            driveFileId: historyInput.driveFileId,
            driveFileName: historyInput.driveFileName,
            copiedDriveFileId: historyInput.copiedDriveFileId,
            youtubeVideoId: historyInput.youtubeVideoId,
            finalTitle: historyInput.finalTitle,
            publishedUrl: historyInput.publishedUrl,
            publishedAt: "2026-07-08 11:00:00"
          };
        }
      })
    );

    assert.equal(upload.youtubeVideoId, "yt-123");
    assert.equal(upload.publishedUrl, "https://www.youtube.com/watch?v=yt-123");
    assert.equal(upload.copiedDriveFileId, "copied-after-upload");
    assert.equal(copiedToFolder, "uploaded-folder-id");
    assert.equal(markedVideoId, "yt-123");
    assert.equal(recordedTitle, "Edited Public Title");
  });

  it("keeps the draft published and records history when the Drive copy fails after the YouTube upload", async () => {
    let failedCalled = false;
    let publishedVideoId = "";
    let historyVideoId = "";

    const upload = await publishDraft(
      12,
      input,
      makeDeps({
        copyUploadedDriveFile: async () => {
          throw new Error("Drive copy quota exceeded");
        },
        markDraftPublished: (_draftId, youtubeVideoId) => {
          publishedVideoId = youtubeVideoId;
        },
        markDraftFailed: () => {
          failedCalled = true;
        },
        recordHistory: (historyInput) => {
          historyVideoId = historyInput.youtubeVideoId;
          return {
            id: 6,
            driveFileId: historyInput.driveFileId,
            driveFileName: historyInput.driveFileName,
            copiedDriveFileId: historyInput.copiedDriveFileId ?? null,
            youtubeVideoId: historyInput.youtubeVideoId,
            finalTitle: historyInput.finalTitle,
            publishedUrl: historyInput.publishedUrl,
            publishedAt: "2026-07-08 11:00:00"
          };
        }
      })
    );

    assert.equal(upload.youtubeVideoId, "yt-123");
    assert.equal(upload.copiedDriveFileId, null);
    assert.equal(historyVideoId, "yt-123");
    assert.equal(publishedVideoId, "yt-123");
    assert.equal(failedCalled, false);
  });

  it("maps invalid Google authorization during YouTube upload to a reconnect error", async () => {
    let copyAttempted = false;
    let failedMessage = "";

    await assert.rejects(
      () =>
        publishDraft(
          12,
          input,
          makeDeps({
            uploadToYoutube: async () => {
              const error = new Error("invalid_grant");
              Object.assign(error, {
                response: {
                  data: {
                    error: "invalid_grant",
                    error_description: "Token has been expired or revoked."
                  }
                }
              });
              throw error;
            },
            copyUploadedDriveFile: async () => {
              copyAttempted = true;
              return "copy-should-not-run";
            },
            markDraftFailed: (_draftId, message) => {
              failedMessage = message;
            }
          })
        ),
      (error) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.status, 401);
        assert.equal(error.code, "YOUTUBE_AUTH_INVALID");
        assert.match(error.message, /Disconnect and reconnect YouTube/);
        return true;
      }
    );

    assert.equal(copyAttempted, false);
    assert.match(failedMessage, /Disconnect and reconnect YouTube/);
  });

  it("refuses a second publish while another publish holds the claim", async () => {
    let uploadAttempted = false;

    await assert.rejects(
      () =>
        publishDraft(
          12,
          input,
          makeDeps({
            claimDraftForPublish: () => null,
            uploadToYoutube: async () => {
              uploadAttempted = true;
              return { videoId: "yt-dupe", url: "https://www.youtube.com/watch?v=yt-dupe" };
            }
          })
        ),
      (error) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.status, 409);
        assert.equal(error.code, "DRAFT_PUBLISH_IN_PROGRESS");
        return true;
      }
    );

    assert.equal(uploadAttempted, false);
  });

  it("refuses to publish a Drive file that is already in upload history", async () => {
    let claimAttempted = false;
    let uploadAttempted = false;

    await assert.rejects(
      () =>
        publishDraft(
          12,
          input,
          makeDeps({
            isDriveFileAlreadyPublished: (driveFileId) => driveFileId === "drive-video-1",
            claimDraftForPublish: () => {
              claimAttempted = true;
              return "claim-token";
            },
            uploadToYoutube: async () => {
              uploadAttempted = true;
              return { videoId: "yt-dupe", url: "https://www.youtube.com/watch?v=yt-dupe" };
            }
          })
        ),
      (error) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.status, 409);
        assert.equal(error.code, "VIDEO_ALREADY_PUBLISHED");
        return true;
      }
    );

    assert.equal(claimAttempted, false);
    assert.equal(uploadAttempted, false);
  });

  it("releases the publish claim when the upload fails so the draft can be retried", async () => {
    const released: Array<[number, string]> = [];

    await assert.rejects(
      () =>
        publishDraft(
          12,
          input,
          makeDeps({
            claimDraftForPublish: () => "claim-abc",
            releaseDraftPublishClaim: (draftId, token) => {
              released.push([draftId, token]);
            },
            uploadToYoutube: async () => {
              throw new Error("upload exploded");
            }
          })
        ),
      /upload exploded/
    );

    assert.deepEqual(released, [[12, "claim-abc"]]);
  });
});
