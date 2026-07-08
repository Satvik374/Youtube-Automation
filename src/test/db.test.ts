import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  deleteConnection,
  getConnection,
  insertUploadHistory,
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
