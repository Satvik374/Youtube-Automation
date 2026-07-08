const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{8,}$/;

export function parseDriveFolderId(input: string): string {
  const value = input.trim();

  if (!value) {
    throw new Error("Drive folder URL or ID is required.");
  }

  if (DRIVE_ID_PATTERN.test(value)) {
    return value;
  }

  try {
    const url = new URL(value);
    const folderMatch = url.pathname.match(/\/folders\/([^/?#]+)/);
    const id = folderMatch?.[1] ?? url.searchParams.get("id") ?? "";

    if (DRIVE_ID_PATTERN.test(id)) {
      return id;
    }
  } catch {
    throw new Error("Drive folder must be a valid Google Drive folder URL or folder ID.");
  }

  throw new Error("Drive folder must be a valid Google Drive folder URL or folder ID.");
}
