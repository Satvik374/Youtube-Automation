import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { GeneratedMetadata } from "./metadata";

export type Provider = "drive" | "youtube";

export type ConnectionRow = {
  provider: Provider;
  accountEmail: string | null;
  accessToken: string;
  refreshToken: string | null;
  expiryDate: number | null;
  scope: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SaveConnectionInput = {
  provider: Provider;
  accountEmail?: string | null;
  accessToken: string;
  refreshToken?: string | null;
  expiryDate?: number | null;
  scope?: string | null;
};

export type UploadDraftStatus = "pending" | "published" | "failed";

export type UploadDraftRow = {
  id: number;
  driveFileId: string;
  driveFileName: string;
  driveMimeType: string | null;
  driveSize: string | null;
  title: string;
  description: string;
  tags: string[];
  status: UploadDraftStatus;
  youtubeVideoId: string | null;
  errorMessage: string | null;
  publishClaimedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateUploadDraftInput = {
  driveFileId: string;
  driveFileName: string;
  driveMimeType?: string | null;
  driveSize?: string | null;
  metadata: GeneratedMetadata;
};

export type UploadHistoryRow = {
  id: number;
  driveFileId: string;
  driveFileName: string;
  copiedDriveFileId: string | null;
  youtubeVideoId: string;
  finalTitle: string;
  publishedUrl: string;
  publishedAt: string;
};

export type CreateUploadHistoryInput = {
  driveFileId: string;
  driveFileName: string;
  copiedDriveFileId?: string | null;
  youtubeVideoId: string;
  finalTitle: string;
  publishedUrl: string;
};

let database: DatabaseSync | null = null;
type DatabaseSyncConstructor = new (location: string) => DatabaseSync;

let databaseSyncConstructor: DatabaseSyncConstructor | null = null;
const require = createRequire(import.meta.url);

function getDatabaseSyncConstructor(): DatabaseSyncConstructor {
  if (!databaseSyncConstructor) {
    databaseSyncConstructor = (require("node:sqlite") as typeof import("node:sqlite")).DatabaseSync;
  }

  return databaseSyncConstructor;
}

function databasePath(): string {
  return process.env.SQLITE_PATH?.trim() || join(process.cwd(), "data", "app.sqlite");
}

export function getDb(): DatabaseSync {
  if (database) {
    return database;
  }

  const path = databasePath();
  mkdirSync(dirname(path), { recursive: true });
  database = new (getDatabaseSyncConstructor())(path);
  initializeSchema(database);
  return database;
}

export function resetDbForTests(path: string): void {
  database?.close();
  database = new (getDatabaseSyncConstructor())(path);
  initializeSchema(database);
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS connections (
      provider TEXT PRIMARY KEY CHECK (provider IN ('drive', 'youtube')),
      account_email TEXT,
      access_token TEXT NOT NULL,
      refresh_token TEXT,
      expiry_date INTEGER,
      scope TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS upload_drafts (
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
      publish_claim_token TEXT,
      publish_claimed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS upload_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      drive_file_id TEXT NOT NULL UNIQUE,
      drive_file_name TEXT NOT NULL,
      copied_drive_file_id TEXT,
      youtube_video_id TEXT NOT NULL UNIQUE,
      final_title TEXT NOT NULL,
      published_url TEXT NOT NULL,
      published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const historyColumns = db.prepare("PRAGMA table_info(upload_history)").all() as { name: string }[];
  if (!historyColumns.some((column) => column.name === "copied_drive_file_id")) {
    db.exec("ALTER TABLE upload_history ADD COLUMN copied_drive_file_id TEXT");
  }

  const draftColumns = db.prepare("PRAGMA table_info(upload_drafts)").all() as { name: string }[];
  if (!draftColumns.some((column) => column.name === "publish_claim_token")) {
    db.exec("ALTER TABLE upload_drafts ADD COLUMN publish_claim_token TEXT");
  }
  if (!draftColumns.some((column) => column.name === "publish_claimed_at")) {
    db.exec("ALTER TABLE upload_drafts ADD COLUMN publish_claimed_at TEXT");
  }
}

type ConnectionDbRow = {
  provider: Provider;
  account_email: string | null;
  access_token: string;
  refresh_token: string | null;
  expiry_date: number | null;
  scope: string | null;
  created_at: string;
  updated_at: string;
};

type UploadDraftDbRow = {
  id: number;
  drive_file_id: string;
  drive_file_name: string;
  drive_mime_type: string | null;
  drive_size: string | null;
  title: string;
  description: string;
  tags_json: string;
  status: UploadDraftStatus;
  youtube_video_id: string | null;
  error_message: string | null;
  publish_claimed_at: string | null;
  created_at: string;
  updated_at: string;
};

type UploadHistoryDbRow = {
  id: number;
  drive_file_id: string;
  drive_file_name: string;
  copied_drive_file_id: string | null;
  youtube_video_id: string;
  final_title: string;
  published_url: string;
  published_at: string;
};

function mapConnection(row: ConnectionDbRow): ConnectionRow {
  return {
    provider: row.provider,
    accountEmail: row.account_email,
    accessToken: row.access_token,
    refreshToken: row.refresh_token,
    expiryDate: row.expiry_date,
    scope: row.scope,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function parseTags(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function mapDraft(row: UploadDraftDbRow): UploadDraftRow {
  return {
    id: row.id,
    driveFileId: row.drive_file_id,
    driveFileName: row.drive_file_name,
    driveMimeType: row.drive_mime_type,
    driveSize: row.drive_size,
    title: row.title,
    description: row.description,
    tags: parseTags(row.tags_json),
    status: row.status,
    youtubeVideoId: row.youtube_video_id,
    errorMessage: row.error_message,
    publishClaimedAt: row.publish_claimed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapHistory(row: UploadHistoryDbRow): UploadHistoryRow {
  return {
    id: row.id,
    driveFileId: row.drive_file_id,
    driveFileName: row.drive_file_name,
    copiedDriveFileId: row.copied_drive_file_id,
    youtubeVideoId: row.youtube_video_id,
    finalTitle: row.final_title,
    publishedUrl: row.published_url,
    publishedAt: row.published_at
  };
}

export function getConnection(provider: Provider): ConnectionRow | null {
  const row = getDb()
    .prepare("SELECT * FROM connections WHERE provider = ?")
    .get(provider) as ConnectionDbRow | undefined;

  return row ? mapConnection(row) : null;
}

export function saveConnection(input: SaveConnectionInput): ConnectionRow {
  const existing = getConnection(input.provider);
  const refreshToken = input.refreshToken ?? existing?.refreshToken ?? null;

  getDb()
    .prepare(
      `
      INSERT INTO connections (provider, account_email, access_token, refresh_token, expiry_date, scope, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(provider) DO UPDATE SET
        account_email = excluded.account_email,
        access_token = excluded.access_token,
        refresh_token = excluded.refresh_token,
        expiry_date = excluded.expiry_date,
        scope = excluded.scope,
        updated_at = CURRENT_TIMESTAMP
    `
    )
    .run(
      input.provider,
      input.accountEmail ?? existing?.accountEmail ?? null,
      input.accessToken,
      refreshToken,
      input.expiryDate ?? null,
      input.scope ?? null
    );

  const saved = getConnection(input.provider);
  if (!saved) {
    throw new Error(`Failed to save ${input.provider} connection.`);
  }

  return saved;
}

export function deleteConnection(provider: Provider): void {
  getDb().prepare("DELETE FROM connections WHERE provider = ?").run(provider);
}

export function getSetting(key: string): string {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? "";
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      `
      INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `
    )
    .run(key, value);
}

export function getUploadedDriveFileIds(): Set<string> {
  const rows = getDb().prepare("SELECT drive_file_id FROM upload_history").all() as { drive_file_id: string }[];
  return new Set(rows.map((row) => row.drive_file_id));
}

export function createUploadDraft(input: CreateUploadDraftInput): UploadDraftRow {
  const result = getDb()
    .prepare(
      `
      INSERT INTO upload_drafts (
        drive_file_id,
        drive_file_name,
        drive_mime_type,
        drive_size,
        title,
        description,
        tags_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      input.driveFileId,
      input.driveFileName,
      input.driveMimeType ?? null,
      input.driveSize ?? null,
      input.metadata.title,
      input.metadata.description,
      JSON.stringify(input.metadata.tags)
    );

  const draft = getUploadDraft(Number(result.lastInsertRowid));
  if (!draft) {
    throw new Error("Failed to create upload draft.");
  }

  return draft;
}

export function getUploadDraft(id: number): UploadDraftRow | null {
  const row = getDb().prepare("SELECT * FROM upload_drafts WHERE id = ?").get(id) as UploadDraftDbRow | undefined;
  return row ? mapDraft(row) : null;
}

// When a claim token is given, the write only lands if that publisher still
// owns the claim. A slow publisher whose lease expired and was reclaimed must
// not clear the new owner's claim: a late failure would reopen the draft to a
// third publisher (the duplicate upload the claim exists to prevent), and a
// late publish would overwrite the row with a stale video id. Callers without
// a token keep the old unconditional behaviour. Returns whether a row changed.
export function markDraftPublished(id: number, youtubeVideoId: string, claimToken?: string): boolean {
  const result = getDb()
    .prepare(
      `
      UPDATE upload_drafts
      SET status = 'published', youtube_video_id = ?, error_message = NULL,
          publish_claim_token = NULL, publish_claimed_at = NULL, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND (? IS NULL OR publish_claim_token = ?)
    `
    )
    .run(youtubeVideoId, id, claimToken ?? null, claimToken ?? null);
  return Number(result.changes) > 0;
}

export function markDraftFailed(id: number, message: string, claimToken?: string): boolean {
  const result = getDb()
    .prepare(
      `
      UPDATE upload_drafts
      SET status = 'failed', error_message = ?,
          publish_claim_token = NULL, publish_claimed_at = NULL, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND (? IS NULL OR publish_claim_token = ?)
    `
    )
    .run(message, id, claimToken ?? null, claimToken ?? null);
  return Number(result.changes) > 0;
}

// A publish claim is a lease on one draft: exactly one publisher may hold it, so a
// double-click, a second tab, or a retried request cannot upload the same video
// publicly twice. The lease expires so a crashed publish does not lock the draft
// forever; a live publisher renews it while the upload runs. The token makes
// renew/release and the published/failed writes owner-only, so a publisher
// whose lease expired and was reclaimed cannot clear the new owner's claim.
export const PUBLISH_CLAIM_LEASE_MS = 15 * 60 * 1000;

export function claimDraftForPublish(id: number, now: Date = new Date()): string | null {
  const token = randomUUID();
  const staleBefore = new Date(now.getTime() - PUBLISH_CLAIM_LEASE_MS).toISOString();
  const result = getDb()
    .prepare(
      `
      UPDATE upload_drafts
      SET publish_claim_token = ?, publish_claimed_at = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND status IN ('pending', 'failed')
        AND (publish_claimed_at IS NULL OR publish_claimed_at <= ?)
    `
    )
    .run(token, now.toISOString(), id, staleBefore);

  return Number(result.changes) > 0 ? token : null;
}

export function renewDraftPublishClaim(id: number, token: string, now: Date = new Date()): boolean {
  const result = getDb()
    .prepare(
      `
      UPDATE upload_drafts
      SET publish_claimed_at = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND publish_claim_token = ?
    `
    )
    .run(now.toISOString(), id, token);

  return Number(result.changes) > 0;
}

export function releaseDraftPublishClaim(id: number, token: string): void {
  getDb()
    .prepare(
      `
      UPDATE upload_drafts
      SET publish_claim_token = NULL, publish_claimed_at = NULL, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND publish_claim_token = ?
    `
    )
    .run(id, token);
}

export function insertUploadHistory(input: CreateUploadHistoryInput): UploadHistoryRow {
  const result = getDb()
    .prepare(
      `
      INSERT INTO upload_history (drive_file_id, drive_file_name, copied_drive_file_id, youtube_video_id, final_title, published_url)
      VALUES (?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      input.driveFileId,
      input.driveFileName,
      input.copiedDriveFileId ?? null,
      input.youtubeVideoId,
      input.finalTitle,
      input.publishedUrl
    );

  const row = getDb()
    .prepare("SELECT * FROM upload_history WHERE id = ?")
    .get(Number(result.lastInsertRowid)) as UploadHistoryDbRow | undefined;

  if (!row) {
    throw new Error("Failed to record upload history.");
  }

  return mapHistory(row);
}

export function listRecentUploads(limit = 10): UploadHistoryRow[] {
  const rows = getDb()
    .prepare("SELECT * FROM upload_history ORDER BY published_at DESC, id DESC LIMIT ?")
    .all(limit) as UploadHistoryDbRow[];

  return rows.map(mapHistory);
}
