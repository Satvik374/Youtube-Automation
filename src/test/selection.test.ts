import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { selectRandomUnusedVideo } from "../lib/google-drive";

describe("selectRandomUnusedVideo", () => {
  const files = [
    { id: "a", name: "first.mp4", mimeType: "video/mp4", size: "10" },
    { id: "b", name: "second.mp4", mimeType: "video/mp4", size: "20" },
    { id: "c", name: "third.mov", mimeType: "video/quicktime", size: "30" }
  ];

  it("returns null when every file is uploaded", () => {
    assert.equal(selectRandomUnusedVideo(files, new Set(["a", "b", "c"]), () => 0), null);
  });

  it("selects only unused video files", () => {
    const selected = selectRandomUnusedVideo(files, new Set(["a"]), () => 0);
    assert.equal(selected?.id, "b");
  });
});
