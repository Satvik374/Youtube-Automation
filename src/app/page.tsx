"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  History,
  LoaderCircle,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  UploadCloud,
  WandSparkles,
  Youtube
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

type SetupStatus = {
  appUrl: string;
  redirectUris: {
    drive: string;
    youtube: string;
  };
  missing: string[];
  googleConfigured: boolean;
  evomapConfigured: boolean;
  ready: boolean;
};

type UploadHistory = {
  id: number;
  driveFileId: string;
  driveFileName: string;
  youtubeVideoId: string;
  finalTitle: string;
  publishedUrl: string;
  publishedAt: string;
};

type AppStatus = {
  setup: SetupStatus;
  driveConnected: boolean;
  youtubeConnected: boolean;
  driveAccountEmail: string;
  youtubeAccountEmail: string;
  driveFolderId: string;
  recentUploads: UploadHistory[];
};

type UploadDraft = {
  id: number;
  driveFileId: string;
  driveFileName: string;
  title: string;
  description: string;
  tags: string[];
};

const emptyStatus: AppStatus = {
  setup: {
    appUrl: "http://localhost:3000",
    redirectUris: {
      drive: "http://localhost:3000/api/auth/drive/callback",
      youtube: "http://localhost:3000/api/auth/youtube/callback"
    },
    missing: [],
    googleConfigured: false,
    evomapConfigured: false,
    ready: false
  },
  driveConnected: false,
  youtubeConnected: false,
  driveAccountEmail: "",
  youtubeAccountEmail: "",
  driveFolderId: "",
  recentUploads: []
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message ?? "Request failed.");
  }

  return data as T;
}

function splitTags(value: string): string[] {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function StatusPill({ ready, label, detail }: { ready: boolean; label: string; detail: string }) {
  return (
    <div className={`status-pill ${ready ? "is-ready" : "is-waiting"}`}>
      {ready ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
      <div>
        <strong>{label}</strong>
        <span>{detail}</span>
      </div>
    </div>
  );
}

export default function Home() {
  const [status, setStatus] = useState<AppStatus>(emptyStatus);
  const [folderInput, setFolderInput] = useState("");
  const [draft, setDraft] = useState<UploadDraft | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState<"status" | "settings" | "draft" | "publish" | "">("status");

  const canGenerate = useMemo(
    () => status.driveConnected && status.youtubeConnected && Boolean(status.driveFolderId) && status.setup.evomapConfigured,
    [status]
  );

  async function refreshStatus() {
    setLoading((current) => current || "status");
    try {
      const data = await requestJson<AppStatus>("/api/status");
      setStatus(data);
      setFolderInput(data.driveFolderId);
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Could not load status.");
    } finally {
      setLoading((current) => (current === "status" ? "" : current));
    }
  }

  useEffect(() => {
    void refreshStatus();

    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const oauthError = params.get("error");

    if (connected) {
      setNotice(`${connected === "drive" ? "Google Drive" : "YouTube"} connected successfully.`);
      window.history.replaceState({}, "", "/");
    }

    if (oauthError) {
      setError(oauthError);
      window.history.replaceState({}, "", "/");
    }
  }, []);

  async function saveFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading("settings");

    try {
      const data = await requestJson<{ driveFolderId: string }>("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ driveFolderInput: folderInput })
      });
      setNotice("Drive folder saved.");
      setStatus((current) => ({ ...current, driveFolderId: data.driveFolderId }));
      setFolderInput(data.driveFolderId);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save folder.");
    } finally {
      setLoading("");
    }
  }

  async function generateDraft() {
    setError("");
    setNotice("");
    setLoading("draft");

    try {
      const data = await requestJson<{ draft: UploadDraft }>("/api/drafts", { method: "POST" });
      setDraft(data.draft);
      setTitle(data.draft.title);
      setDescription(data.draft.description);
      setTagsText(data.draft.tags.join(", "));
      setNotice(`Draft created from ${data.draft.driveFileName}.`);
    } catch (draftError) {
      setError(draftError instanceof Error ? draftError.message : "Could not create draft.");
    } finally {
      setLoading("");
    }
  }

  async function publishDraft() {
    if (!draft) {
      return;
    }

    setError("");
    setNotice("");
    setLoading("publish");

    try {
      const data = await requestJson<{ upload: UploadHistory }>(`/api/drafts/${draft.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          tags: splitTags(tagsText)
        })
      });

      setNotice(`Published publicly: ${data.upload.finalTitle}`);
      setDraft(null);
      setTitle("");
      setDescription("");
      setTagsText("");
      await refreshStatus();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Could not publish video.");
    } finally {
      setLoading("");
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Local creator automation</p>
          <h1>YouTube Shorts Automater</h1>
        </div>
        <button className="icon-button" onClick={refreshStatus} type="button" aria-label="Refresh status">
          <RefreshCw size={18} className={loading === "status" ? "spin" : ""} />
        </button>
      </header>

      <section className="status-grid" aria-label="Setup status">
        <StatusPill
          ready={status.setup.googleConfigured}
          label="Google OAuth"
          detail={status.setup.googleConfigured ? "Client configured" : "Missing Google credentials"}
        />
        <StatusPill
          ready={status.driveConnected}
          label="Drive"
          detail={status.driveAccountEmail || "Connect Drive account"}
        />
        <StatusPill
          ready={status.youtubeConnected}
          label="YouTube"
          detail={status.youtubeAccountEmail || "Connect YouTube account"}
        />
        <StatusPill ready={Boolean(status.driveFolderId)} label="Folder" detail={status.driveFolderId || "Folder URL/ID required"} />
        <StatusPill ready={status.setup.evomapConfigured} label="Evomap" detail={status.setup.evomapConfigured ? "AI ready" : "API key missing"} />
      </section>

      {(notice || error) && (
        <section className={`message-band ${error ? "is-error" : "is-success"}`}>
          {error ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span>{error || notice}</span>
        </section>
      )}

      <section className="main-grid">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">Accounts</p>
              <h2>Connect services</h2>
            </div>
            <Settings2 size={20} />
          </div>

          <div className="connect-list">
            <div className="connect-row">
              <div className="connect-icon drive-icon">
                <FolderOpen size={22} />
              </div>
              <div>
                <strong>Google Drive</strong>
                <span>{status.driveConnected ? status.driveAccountEmail || "Connected" : "Choose the account that owns your Shorts folder."}</span>
              </div>
              <a className="button secondary" href="/api/auth/drive/start">
                Connect
              </a>
            </div>

            <div className="connect-row">
              <div className="connect-icon youtube-icon">
                <Youtube size={22} />
              </div>
              <div>
                <strong>YouTube</strong>
                <span>{status.youtubeConnected ? status.youtubeAccountEmail || "Connected" : "Choose the channel account for public uploads."}</span>
              </div>
              <a className="button secondary" href="/api/auth/youtube/start">
                Connect
              </a>
            </div>
          </div>

          <div className="redirect-box">
            <span>Google Cloud redirect URIs</span>
            <code>{status.setup.redirectUris.drive}</code>
            <code>{status.setup.redirectUris.youtube}</code>
          </div>
        </div>

        <form className="panel" onSubmit={saveFolder}>
          <div className="panel-heading">
            <div>
              <p className="section-kicker">Source folder</p>
              <h2>Drive location</h2>
            </div>
            <Save size={20} />
          </div>
          <label className="field-label" htmlFor="folder">
            Google Drive folder URL or ID
          </label>
          <input
            id="folder"
            value={folderInput}
            onChange={(event) => setFolderInput(event.target.value)}
            placeholder="https://drive.google.com/drive/folders/..."
          />
          <button className="button primary" disabled={loading === "settings"} type="submit">
            {loading === "settings" ? <LoaderCircle size={18} className="spin" /> : <Save size={18} />}
            Save folder
          </button>
        </form>

        <section className="panel workspace">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">Upload workspace</p>
              <h2>Generate, review, publish</h2>
            </div>
            <UploadCloud size={22} />
          </div>

          <div className="workflow-steps">
            <span className={canGenerate ? "step is-ready" : "step"}>Ready</span>
            <span className={draft ? "step is-ready" : "step"}>Draft</span>
            <span className="step">Public publish</span>
          </div>

          <button className="generate-button" disabled={loading === "draft" || !canGenerate} onClick={generateDraft} type="button">
            {loading === "draft" ? <LoaderCircle className="spin" size={20} /> : <WandSparkles size={20} />}
            Generate Upload Draft
          </button>

          {!canGenerate && (
            <p className="hint">Connect both accounts, save a Drive folder, and add your Evomap API key before generating a draft.</p>
          )}

          {draft && (
            <div className="draft-editor">
              <div className="draft-source">
                <Sparkles size={18} />
                <span>Selected file</span>
                <strong>{draft.driveFileName}</strong>
              </div>

              <label className="field-label" htmlFor="title">
                Title
              </label>
              <input id="title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} />

              <label className="field-label" htmlFor="description">
                Description
              </label>
              <textarea id="description" value={description} onChange={(event) => setDescription(event.target.value)} rows={5} />

              <label className="field-label" htmlFor="tags">
                Tags
              </label>
              <input id="tags" value={tagsText} onChange={(event) => setTagsText(event.target.value)} />

              <button className="button publish" disabled={loading === "publish"} onClick={publishDraft} type="button">
                {loading === "publish" ? <LoaderCircle size={18} className="spin" /> : <UploadCloud size={18} />}
                Confirm Publish Publicly
              </button>
            </div>
          )}
        </section>

        <section className="panel history-panel">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">Recent uploads</p>
              <h2>Published history</h2>
            </div>
            <History size={20} />
          </div>

          <div className="history-list">
            {status.recentUploads.length === 0 ? (
              <p className="empty-state">No videos published through this app yet.</p>
            ) : (
              status.recentUploads.map((upload) => (
                <a className="history-row" href={upload.publishedUrl} key={upload.id} rel="noreferrer" target="_blank">
                  <div>
                    <strong>{upload.finalTitle}</strong>
                    <span>{upload.driveFileName}</span>
                  </div>
                  <ExternalLink size={18} />
                </a>
              ))
            )}
          </div>
        </section>
      </section>
    </main>
  );
}
