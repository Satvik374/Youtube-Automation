import { getEvomapConfig } from "./config";
import { AppError } from "./errors";
import { parseMetadataResponse, type GeneratedMetadata } from "./metadata";

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

function chatCompletionsUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/v1/chat/completions`;
}

function buildPrompt(fileName: string): string {
  return [
    "Generate YouTube Shorts metadata from this video file name.",
    "Return only valid JSON with keys title, description, and tags.",
    "Rules: title must be engaging and under 100 characters; description must be concise; tags must be an array of 8 to 15 relevant strings.",
    `File name: ${fileName}`
  ].join("\n");
}

export async function generateMetadataFromEvomap(fileName: string): Promise<GeneratedMetadata> {
  const config = getEvomapConfig();
  const response = await fetch(chatCompletionsUrl(config.evomapBaseUrl), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.evomapApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: config.evomapModel,
      messages: [
        {
          role: "system",
          content: "You are a YouTube Shorts metadata expert. You write accurate, non-clickbait metadata."
        },
        {
          role: "user",
          content: buildPrompt(fileName)
        }
      ],
      temperature: 0.7
    })
  });

  if (!response.ok) {
    const body = await response.text();
    throw new AppError(`Evomap request failed with status ${response.status}: ${body.slice(0, 180)}`, 502, "EVOMAP_FAILED");
  }

  const data = (await response.json()) as ChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new AppError("Evomap did not return metadata content.", 502, "EVOMAP_EMPTY_RESPONSE");
  }

  return parseMetadataResponse(content, fileName);
}
