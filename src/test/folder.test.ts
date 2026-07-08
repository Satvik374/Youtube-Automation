import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseDriveFolderId } from "../lib/folder";

describe("parseDriveFolderId", () => {
  it("accepts a raw Google Drive folder id", () => {
    assert.equal(parseDriveFolderId("1AbC_def-234567890"), "1AbC_def-234567890");
  });

  it("parses a folders URL", () => {
    assert.equal(
      parseDriveFolderId("https://drive.google.com/drive/folders/1FolderId_ABC?usp=sharing"),
      "1FolderId_ABC"
    );
  });

  it("parses an open id URL", () => {
    assert.equal(parseDriveFolderId("https://drive.google.com/open?id=1OpenFolder_ABC"), "1OpenFolder_ABC");
  });

  it("rejects empty values", () => {
    assert.throws(() => parseDriveFolderId("   "), /Drive folder/);
  });
});
