import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { describe, it } from "node:test";
import {
  publishDraft,
  type PublishInput,
  type PublishWorkflowDependencies
} from "../lib/workflow";
import type { UploadDraftRow } from "../lib/db";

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
    markDraftPublished: () => undefined,
    markDraftFailed: () => undefined,
    recordHistory: (historyInput) => ({
      id: 4,
      driveFileId: historyInput.driveFileId,
      driveFileName: historyInput.driveFileName,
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

  it("writes history and marks the draft as published after upload", async () => {
    let markedVideoId = "";
    let recordedTitle = "";

    const upload = await publishDraft(
      12,
      input,
      makeDeps({
        markDraftPublished: (_draftId, youtubeVideoId) => {
          markedVideoId = youtubeVideoId;
        },
        recordHistory: (historyInput) => {
          recordedTitle = historyInput.finalTitle;
          return {
            id: 5,
            driveFileId: historyInput.driveFileId,
            driveFileName: historyInput.driveFileName,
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
    assert.equal(markedVideoId, "yt-123");
    assert.equal(recordedTitle, "Edited Public Title");
  });
});
