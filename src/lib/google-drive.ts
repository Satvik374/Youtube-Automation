export type DriveVideoFile = {
  id: string;
  name: string;
  mimeType?: string | null;
  size?: string | null;
};

const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".m4v", ".webm", ".mpeg", ".mpg", ".avi", ".mkv"]);

function hasVideoExtension(fileName: string): boolean {
  const lowerName = fileName.toLowerCase();
  return [...VIDEO_EXTENSIONS].some((extension) => lowerName.endsWith(extension));
}

export function isDriveVideoFile(file: DriveVideoFile): boolean {
  return Boolean(file.id && file.name && (file.mimeType?.startsWith("video/") || hasVideoExtension(file.name)));
}

export function selectRandomUnusedVideo(
  files: DriveVideoFile[],
  uploadedIds: Set<string>,
  random: () => number = Math.random
): DriveVideoFile | null {
  const available = files.filter((file) => isDriveVideoFile(file) && !uploadedIds.has(file.id));

  if (available.length === 0) {
    return null;
  }

  const index = Math.min(Math.floor(random() * available.length), available.length - 1);
  return available[index];
}
