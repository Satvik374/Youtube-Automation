import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildFallbackMetadata, parseMetadataResponse } from "../lib/metadata";

describe("parseMetadataResponse", () => {
  it("parses JSON metadata", () => {
    const result = parseMetadataResponse(
      "{\"title\":\"Amazing Short\",\"description\":\"Watch this moment\",\"tags\":[\"shorts\",\"viral\"]}",
      "amazing-short.mp4"
    );

    assert.deepEqual(result, {
      title: "Amazing Short",
      description: "Watch this moment",
      tags: ["shorts", "viral"]
    });
  });

  it("extracts JSON from fenced responses", () => {
    const result = parseMetadataResponse(
      "```json\n{\"title\":\"File Name\",\"description\":\"Clean description\",\"tags\":[\"tag one\"]}\n```",
      "file-name.mp4"
    );

    assert.equal(result.title, "File Name");
    assert.deepEqual(result.tags, ["tag one"]);
  });

  it("falls back when response is malformed", () => {
    const result = parseMetadataResponse("not json", "funny-cat-video.mp4");
    assert.deepEqual(result, buildFallbackMetadata("funny-cat-video.mp4"));
  });
});
