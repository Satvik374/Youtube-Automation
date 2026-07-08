import type { Readable } from "node:stream";
import { google } from "googleapis";
import { AppError } from "./errors";
import { getAuthorizedOAuthClient } from "./oauth";

export type YouTubeUploadInput = {
  title: string;
  description: string;
  tags: string[];
  media: Readable;
};

export type YouTubeUploadResult = {
  videoId: string;
  url: string;
};

export async function uploadPublicVideoToYoutube(input: YouTubeUploadInput): Promise<YouTubeUploadResult> {
  const youtube = google.youtube({
    version: "v3",
    auth: getAuthorizedOAuthClient("youtube")
  });

  const response = await youtube.videos.insert({
    part: ["snippet", "status"],
    requestBody: {
      snippet: {
        title: input.title,
        description: input.description,
        tags: input.tags
      },
      status: {
        privacyStatus: "public",
        selfDeclaredMadeForKids: false
      }
    },
    media: {
      body: input.media
    }
  });

  const videoId = response.data.id;

  if (!videoId) {
    throw new AppError("YouTube did not return a video ID.", 502, "YOUTUBE_UPLOAD_MISSING_ID");
  }

  return {
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`
  };
}
