import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createUploadDraft, type DraftWorkflowDependencies } from "../lib/workflow";

function makeDeps(overrides: Partial<DraftWorkflowDependencies> = {}): DraftWorkflowDependencies {
  return {
    hasConnection: () => true,
    getDriveFolderId: () => "folder-123",
    getUploadedDriveFileIds: () => new Set(),
    listDriveVideos: async () => [{ id: "video-1", name: "wild-save.mp4", mimeType: "video/mp4", size: "42" }],
    generateMetadata: async () => ({
      title: "Wild Save",
      description: "A dramatic short moment.",
      tags: ["shorts", "sports"]
    }),
    saveDraft: (input) => ({
      id: 7,
      driveFileId: input.driveFileId,
      driveFileName: input.driveFileName,
      driveMimeType: input.driveMimeType ?? null,
      driveSize: input.driveSize ?? null,
      title: input.metadata.title,
      description: input.metadata.description,
      tags: input.metadata.tags,
      status: "pending",
      youtubeVideoId: null,
      errorMessage: null,
      publishClaimedAt: null,
      createdAt: "2026-07-08 10:00:00",
      updatedAt: "2026-07-08 10:00:00"
    }),
    random: () => 0,
    ...overrides
  };
}

describe("createUploadDraft", () => {
  it("rejects when Drive is not connected", async () => {
    await assert.rejects(
      () =>
        createUploadDraft(
          makeDeps({
            hasConnection: (provider) => provider !== "drive"
          })
        ),
      /Google Drive is not connected/
    );
  });

  it("rejects when YouTube is not connected", async () => {
    await assert.rejects(
      () =>
        createUploadDraft(
          makeDeps({
            hasConnection: (provider) => provider !== "youtube"
          })
        ),
      /YouTube is not connected/
    );
  });

  it("rejects when no folder is saved", async () => {
    await assert.rejects(() => createUploadDraft(makeDeps({ getDriveFolderId: () => "" })), /Drive folder/);
  });

  it("rejects when every video is already uploaded", async () => {
    await assert.rejects(
      () => createUploadDraft(makeDeps({ getUploadedDriveFileIds: () => new Set(["video-1"]) })),
      /No unused videos/
    );
  });

  it("creates a draft with generated metadata for one unused video", async () => {
    const draft = await createUploadDraft(makeDeps());

    assert.equal(draft.id, 7);
    assert.equal(draft.driveFileId, "video-1");
    assert.equal(draft.title, "Wild Save");
    assert.deepEqual(draft.tags, ["shorts", "sports"]);
  });
});
