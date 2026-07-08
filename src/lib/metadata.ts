import { z } from "zod";

export type GeneratedMetadata = {
  title: string;
  description: string;
  tags: string[];
};

const MetadataSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  tags: z.array(z.string().trim().min(1)).min(1).default(["shorts"])
});

function removeExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "");
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function humanizeFileName(fileName: string): string {
  const base = removeExtension(fileName)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return titleCase(base || "New YouTube Short");
}

export function buildFallbackMetadata(fileName: string): GeneratedMetadata {
  const title = humanizeFileName(fileName);

  return {
    title,
    description: `${title}. Watch this short video and follow for more.`,
    tags: ["shorts", "youtube shorts", title.toLowerCase()]
  };
}

function extractJson(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const firstBrace = raw.indexOf("{");
  const lastBrace = raw.lastIndexOf("}");

  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return raw.slice(firstBrace, lastBrace + 1);
  }

  return raw.trim();
}

function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const tag of tags) {
    const cleanTag = tag.replace(/^#/, "").trim();
    const key = cleanTag.toLowerCase();

    if (cleanTag && !seen.has(key)) {
      seen.add(key);
      normalized.push(cleanTag);
    }
  }

  return normalized.slice(0, 15);
}

export function parseMetadataResponse(raw: string, fileName: string): GeneratedMetadata {
  try {
    const parsed = MetadataSchema.parse(JSON.parse(extractJson(raw)));
    const tags = normalizeTags(parsed.tags);

    if (tags.length === 0) {
      return buildFallbackMetadata(fileName);
    }

    return {
      title: parsed.title.slice(0, 100),
      description: parsed.description,
      tags
    };
  } catch {
    return buildFallbackMetadata(fileName);
  }
}
