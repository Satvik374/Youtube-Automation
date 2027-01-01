import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  claimDraftForPublish,
  createUploadDraft,
  deleteConnection,
  getConnection,
  getUploadDraft,
  insertUploadHistory,
  markDraftFailed,
  markDraftPublished,
  releaseDraftPublishClaim,
  renewDraftPublishClaim,
  resetDbForTests,
  saveConnection
} from "../lib/db";

describe("database connection and history helpers", () => {
  it("deletes a saved provider connection", () => {
    resetDbForTests(join(tmpdir(), `youtube-automation-${Date.now()}-connection.sqlite`));
    saveConnection({
      provider: "drive",
      accountEmail: "creator@example.com",
      accessToken: "access-token",
      refreshToken: "refresh-token"
    });

    assert.equal(getConnection("drive")?.accountEmail, "creator@example.com");
    deleteConnection("drive");
    assert.equal(getConnection("drive"), null);
  });

  it("records the copied Drive file id in upload history", () => {
    resetDbForTests(join(tmpdir(), `youtube-automation-${Date.now()}-history.sqlite`));

    const row = insertUploadHistory({
      driveFileId: "source-drive-id",
      driveFileName: "short.mp4",
      youtubeVideoId: "youtube-id",
      finalTitle: "Published Short",
      publishedUrl: "https://www.youtube.com/watch?v=youtube-id",
      copiedDriveFileId: "copied-drive-id"
    });

    assert.equal(row.copiedDriveFileId, "copied-drive-id");
  });
});

describe("draft publish claim", () => {
  function makeDraft() {
    resetDbForTests(join(tmpdir(), `youtube-automation-${Date.now()}-${Math.random()}-claim.sqlite`));
    return createUploadDraft({
      driveFileId: "drive-video-1",
      driveFileName: "short.mp4",
      metadata: { title: "Short", description: "Desc", tags: ["shorts"] }
    });
  }

  it("grants the claim to exactly one publisher until it is released", () => {
    const draft = makeDraft();
    const token = claimDraftForPublish(draft.id);
    assert.ok(token);
    assert.equal(claimDraftForPublish(draft.id), null);
    assert.ok(getUploadDraft(draft.id)?.publishClaimedAt);

    releaseDraftPublishClaim(draft.id, "not-the-owner");
    assert.equal(claimDraftForPublish(draft.id), null);

    releaseDraftPublishClaim(draft.id, token);
    assert.ok(claimDraftForPublish(draft.id));
  });

  it("lets a stale claim be reclaimed after the lease expires, but not a renewed one", () => {
    const draft = makeDraft();
    const start = new Date("2027-01-01T00:00:00.000Z");
    const token = claimDraftForPublish(draft.id, start);
    assert.ok(token);

    const withinLease = new Date(start.getTime() + 14 * 60 * 1000);
    assert.equal(claimDraftForPublish(draft.id, withinLease), null);
    assert.equal(renewDraftPublishClaim(draft.id, token, withinLease), true);
    assert.equal(renewDraftPublishClaim(draft.id, "not-the-owner", withinLease), false);

    const afterOriginalLease = new Date(start.getTime() + 16 * 60 * 1000);
    assert.equal(claimDraftForPublish(draft.id, afterOriginalLease), null);

    const afterRenewedLease = new Date(withinLease.getTime() + 16 * 60 * 1000);
    const reclaimed = claimDraftForPublish(draft.id, afterRenewedLease);
    assert.ok(reclaimed);
    assert.notEqual(reclaimed, token);
  });

  it("clears the claim on failure and on publish, and never claims a published draft", () => {
    const draft = makeDraft();
    assert.ok(claimDraftForPublish(draft.id));
    markDraftFailed(draft.id, "boom");
    assert.equal(getUploadDraft(draft.id)?.publishClaimedAt, null);
    assert.ok(claimDraftForPublish(draft.id));

    markDraftPublished(draft.id, "yt-1");
    assert.equal(getUploadDraft(draft.id)?.publishClaimedAt, null);
    assert.equal(claimDraftForPublish(draft.id), null);
  });

  it("a stale publisher's late failure cannot clear the new owner's claim", () => {
    const draft = makeDraft();
    const start = new Date("2027-01-01T00:00:00.000Z");
    const staleToken = claimDraftForPublish(draft.id, start);
    assert.ok(staleToken);

    // The first publisher stalls past its lease; a second one reclaims.
    const reclaimAt = new Date(start.getTime() + 16 * 60 * 1000);
    const ownerToken = claimDraftForPublish(draft.id, reclaimAt);
    assert.ok(ownerToken);
    assert.notEqual(ownerToken, staleToken);

    // The slow first publisher finally fails. Its write must not wipe the
    // new owner's claim or reopen the draft to a third publisher.
    markDraftFailed(draft.id, "late failure", staleToken);
    const after = getUploadDraft(draft.id);
    assert.equal(after?.status, "pending");
    assert.equal(after?.errorMessage, null);
    assert.ok(after?.publishClaimedAt);
    assert.equal(claimDraftForPublish(draft.id, reclaimAt), null);

    // The current owner can still record its own failure and free the draft.
    markDraftFailed(draft.id, "owner failure", ownerToken);
    assert.equal(getUploadDraft(draft.id)?.status, "failed");
    assert.equal(getUploadDraft(draft.id)?.publishClaimedAt, null);
    assert.ok(claimDraftForPublish(draft.id, reclaimAt));
  });

  it("a stale publisher's late publish cannot overwrite the new owner's claim", () => {
    const draft = makeDraft();
    const start = new Date("2027-01-01T00:00:00.000Z");
    const staleToken = claimDraftForPublish(draft.id, start);
    assert.ok(staleToken);

    const reclaimAt = new Date(start.getTime() + 16 * 60 * 1000);
    const ownerToken = claimDraftForPublish(draft.id, reclaimAt);
    assert.ok(ownerToken);

    markDraftPublished(draft.id, "yt-stale", staleToken);
    const after = getUploadDraft(draft.id);
    assert.equal(after?.status, "pending");
    assert.equal(after?.youtubeVideoId, null);
    assert.ok(after?.publishClaimedAt);
    assert.equal(claimDraftForPublish(draft.id, reclaimAt), null);

    markDraftPublished(draft.id, "yt-owner", ownerToken);
    assert.equal(getUploadDraft(draft.id)?.status, "published");
    assert.equal(getUploadDraft(draft.id)?.youtubeVideoId, "yt-owner");
    assert.equal(claimDraftForPublish(draft.id, reclaimAt), null);
  });

  it("migrates a pre-claim database so existing drafts can be claimed", () => {
    const path = join(tmpdir(), `youtube-automation-${Date.now()}-${Math.random()}-old-schema.sqlite`);
    const old = new DatabaseSync(path);
    old.exec(`
      CREATE TABLE upload_drafts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        drive_file_id TEXT NOT NULL,
        drive_file_name TEXT NOT NULL,
        drive_mime_type TEXT,
        drive_size TEXT,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        tags_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'failed')),
        youtube_video_id TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO upload_drafts (drive_file_id, drive_file_name, title, description, tags_json)
      VALUES ('drive-video-old', 'old.mp4', 'Old', 'Desc', '["shorts"]');
    `);
    old.close();

    resetDbForTests(path);
    const draft = getUploadDraft(1);
    assert.equal(draft?.driveFileId, "drive-video-old");
    assert.equal(draft?.publishClaimedAt, null);
    assert.ok(claimDraftForPublish(1));
    assert.equal(claimDraftForPublish(1), null);
  });
});
