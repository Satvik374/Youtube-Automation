# YouTube Shorts Automation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local Next.js website that connects separate Google Drive and YouTube accounts, generates upload metadata with Evomap, previews the draft, and publishes a randomly selected unused Drive video to YouTube publicly after confirmation.

**Architecture:** Use a single local Next.js App Router project. Server-side modules own configuration, SQLite persistence, Google OAuth/API clients, Evomap metadata generation, Drive selection, and YouTube publishing; client components render the dashboard and call JSON API routes. SQLite is persisted under `data/app.sqlite` and secrets live only in `.env`.

**Tech Stack:** Next.js, React, TypeScript, Node 24, built-in `node:sqlite`, `googleapis`, `zod`, `lucide-react`, Node test runner, ESLint.

## Global Constraints

- App URL is `http://localhost:3000`.
- Google OAuth redirect URIs are `http://localhost:3000/api/auth/drive/callback` and `http://localhost:3000/api/auth/youtube/callback`.
- Drive and YouTube accounts are connected separately.
- Uploading starts only from the website button; no daily scheduler is included.
- YouTube videos are uploaded with privacy status `public`.
- Generated metadata must be previewed and editable before publishing.
- Duplicate uploads are prevented by local `upload_history`.
- Evomap configuration uses `EVOMAP_BASE_URL=https://api.evomap.ai/` and `EVOMAP_MODEL=evomap-deepseek-v4-flash`.
- Secrets must be stored in `.env` and ignored by git.

---

## File Structure

- `package.json`: scripts and dependencies.
- `.gitignore`: excludes `.env`, local data, build output, dependencies.
- `.env.example`: documents required environment values without secrets.
- `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`: project configuration.
- `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`: dashboard shell, UI, and styling.
- `src/app/api/auth/[provider]/start/route.ts`: starts OAuth for Drive or YouTube.
- `src/app/api/auth/[provider]/callback/route.ts`: handles OAuth callbacks and stores tokens.
- `src/app/api/settings/route.ts`: reads and writes the Drive folder setting.
- `src/app/api/status/route.ts`: returns environment, connection, setting, and history readiness.
- `src/app/api/drafts/route.ts`: creates an upload draft from a random unused Drive video.
- `src/app/api/drafts/[id]/publish/route.ts`: publishes a reviewed draft to YouTube.
- `src/lib/config.ts`: validates environment variables and reports setup status.
- `src/lib/db.ts`: initializes SQLite schema and provides typed database helpers.
- `src/lib/folder.ts`: parses Google Drive folder URLs and raw IDs.
- `src/lib/metadata.ts`: normalizes file names and parses Evomap JSON responses.
- `src/lib/oauth.ts`: builds Google OAuth clients and provider metadata.
- `src/lib/google-drive.ts`: lists video files and creates download streams.
- `src/lib/evomap.ts`: calls Evomap for metadata generation.
- `src/lib/youtube.ts`: uploads videos publicly to YouTube.
- `src/lib/workflow.ts`: coordinates draft creation and publish flow.
- `src/lib/errors.ts`: maps known errors into user-facing API responses.
- `src/test/*.test.ts`: utility and workflow unit tests.

---

### Task 1: Scaffold The Next.js Project

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `next.config.ts`
- Create: `tsconfig.json`
- Create: `eslint.config.mjs`
- Create: `postcss.config.mjs`
- Create: `src/app/layout.tsx`
- Create: `src/app/page.tsx`
- Create: `src/app/globals.css`

**Interfaces:**
- Produces npm scripts: `dev`, `build`, `lint`, `test`, `test:watch`.
- Produces a working dashboard route at `/`.

- [ ] **Step 1: Create project configuration files**

Create `package.json`:

```json
{
  "name": "youtube-shorts-automation",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "lint": "next lint",
    "test": "tsx --test src/test/*.test.ts",
    "test:watch": "tsx --test --watch src/test/*.test.ts"
  },
  "dependencies": {
    "googleapis": "^144.0.0",
    "lucide-react": "^0.468.0",
    "next": "^15.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/node": "^24.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "eslint": "^9.0.0",
    "eslint-config-next": "^15.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0"
  }
}
```

Create `.gitignore`:

```gitignore
node_modules/
.next/
out/
dist/
.env
.env*.local
data/
*.log
```

Create `.env.example`:

```text
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
EVOMAP_API_KEY=your-evomap-api-key
EVOMAP_BASE_URL=https://api.evomap.ai/
EVOMAP_MODEL=evomap-deepseek-v4-flash
APP_URL=http://localhost:3000
```

Create `next.config.ts`:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true
};

export default nextConfig;
```

Create `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "es2022"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

Create `eslint.config.mjs`:

```js
import next from "eslint-config-next";

export default next;
```

Create `postcss.config.mjs`:

```js
export default {
  plugins: {}
};
```

- [ ] **Step 2: Create the first app shell**

Create `src/app/layout.tsx`:

```tsx
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "YouTube Shorts Automater",
  description: "Local Google Drive to YouTube Shorts upload assistant"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

Create `src/app/page.tsx`:

```tsx
export default function Home() {
  return (
    <main className="shell">
      <section className="hero-panel">
        <p className="eyebrow">Local creator automation</p>
        <h1>YouTube Shorts Automater</h1>
        <p className="lede">
          Connect Drive and YouTube separately, generate a reviewed upload draft, and publish one public Short when you are ready.
        </p>
      </section>
    </main>
  );
}
```

Create `src/app/globals.css`:

```css
:root {
  color-scheme: dark;
  --bg: #111315;
  --panel: #1c2024;
  --panel-strong: #252a30;
  --text: #f4f7fb;
  --muted: #9da8b5;
  --line: #343b44;
  --accent: #22c55e;
  --accent-strong: #16a34a;
  --warning: #f59e0b;
  --danger: #ef4444;
  --blue: #38bdf8;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: Arial, Helvetica, sans-serif;
}

button,
input,
textarea {
  font: inherit;
}

.shell {
  min-height: 100vh;
  padding: 32px;
}

.hero-panel {
  max-width: 980px;
  padding: 32px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
}

.eyebrow {
  margin: 0 0 12px;
  color: var(--blue);
  font-size: 14px;
  text-transform: uppercase;
}

h1 {
  margin: 0;
  font-size: 42px;
  letter-spacing: 0;
}

.lede {
  max-width: 720px;
  color: var(--muted);
  line-height: 1.6;
}
```

- [ ] **Step 3: Install dependencies**

Run: `npm install`

Expected: `package-lock.json` is created and dependencies install without errors.

- [ ] **Step 4: Verify scaffold**

Run: `npm run build`

Expected: Next.js production build succeeds and lists route `/`.

- [ ] **Step 5: Commit**

Run:

```bash
git add package.json package-lock.json .gitignore .env.example next.config.ts tsconfig.json eslint.config.mjs postcss.config.mjs src/app/layout.tsx src/app/page.tsx src/app/globals.css
git commit -m "feat: scaffold local Next.js dashboard"
```

Expected: commit succeeds.

---

### Task 2: Add Configuration, SQLite, And Utility Tests

**Files:**
- Create: `src/lib/config.ts`
- Create: `src/lib/db.ts`
- Create: `src/lib/folder.ts`
- Create: `src/lib/metadata.ts`
- Create: `src/test/folder.test.ts`
- Create: `src/test/metadata.test.ts`
- Create: `src/test/selection.test.ts`
- Modify: `package.json`

**Interfaces:**
- Produces `getServerConfig(): ServerConfig`.
- Produces `getSetupStatus(): SetupStatus`.
- Produces `parseDriveFolderId(input: string): string`.
- Produces `parseMetadataResponse(raw: string, fileName: string): GeneratedMetadata`.
- Produces `selectRandomUnusedVideo(files, uploadedIds, random): DriveVideoFile | null`.
- Produces database helpers used by API routes and workflows.

- [ ] **Step 1: Write failing tests for Drive folder parsing**

Create `src/test/folder.test.ts`:

```ts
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
```

- [ ] **Step 2: Write failing tests for metadata parsing**

Create `src/test/metadata.test.ts`:

```ts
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
```

- [ ] **Step 3: Write failing tests for random unused selection**

Create `src/test/selection.test.ts`:

```ts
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
```

- [ ] **Step 4: Implement configuration and utilities**

Create the listed `src/lib/*.ts` files with strict types, pure helpers, and SQLite schema initialization. `src/lib/db.ts` must create `data/app.sqlite`, enable WAL mode, and create `connections`, `settings`, `upload_drafts`, and `upload_history`.

Use `node:sqlite`:

```ts
import { DatabaseSync } from "node:sqlite";
```

Define `DriveVideoFile`, `GeneratedMetadata`, and draft/history row types in their owning modules.

- [ ] **Step 5: Run utility tests**

Run: `npm test`

Expected: folder, metadata, and selection tests pass.

- [ ] **Step 6: Commit**

Run:

```bash
git add package.json src/lib src/test
git commit -m "feat: add local data and utility layer"
```

Expected: commit succeeds.

---

### Task 3: Add OAuth, Settings, Status, And History APIs

**Files:**
- Create: `src/lib/oauth.ts`
- Create: `src/lib/errors.ts`
- Create: `src/app/api/auth/[provider]/start/route.ts`
- Create: `src/app/api/auth/[provider]/callback/route.ts`
- Create: `src/app/api/settings/route.ts`
- Create: `src/app/api/status/route.ts`
- Create: `src/app/api/history/route.ts`
- Modify: `src/lib/db.ts`

**Interfaces:**
- Consumes `getServerConfig`, database helpers, and provider names `drive | youtube`.
- Produces OAuth start and callback routes.
- Produces JSON status shape consumed by the dashboard:

```ts
type AppStatus = {
  setup: SetupStatus;
  driveConnected: boolean;
  youtubeConnected: boolean;
  driveFolderId: string;
  recentUploads: UploadHistoryRow[];
};
```

- [ ] **Step 1: Add provider-aware OAuth helpers**

Implement Drive scopes:

```ts
["https://www.googleapis.com/auth/drive.readonly", "openid", "email", "profile"]
```

Implement YouTube scopes:

```ts
["https://www.googleapis.com/auth/youtube.upload", "openid", "email", "profile"]
```

Use callback paths:

```ts
/api/auth/drive/callback
/api/auth/youtube/callback
```

- [ ] **Step 2: Add OAuth routes**

`GET /api/auth/drive/start` and `GET /api/auth/youtube/start` redirect to Google authorization with `access_type=offline`, `prompt=consent`, and provider-specific scopes.

`GET /api/auth/drive/callback` and `GET /api/auth/youtube/callback` exchange `code`, store tokens, fetch account email from the OpenID userinfo endpoint when possible, and redirect to `/?connected=drive` or `/?connected=youtube`.

- [ ] **Step 3: Add settings/status/history routes**

`GET /api/settings` returns `{ driveFolderId }`.

`POST /api/settings` accepts `{ driveFolderInput: string }`, parses it with `parseDriveFolderId`, stores `drive_folder_id`, and returns `{ driveFolderId }`.

`GET /api/status` returns setup readiness, connections, folder ID, and recent uploads.

`GET /api/history` returns recent upload history.

- [ ] **Step 4: Manual route verification**

Run: `npm run build`

Expected: TypeScript and Next.js route compilation succeed.

- [ ] **Step 5: Commit**

Run:

```bash
git add src/lib src/app/api
git commit -m "feat: add Google connection and settings APIs"
```

Expected: commit succeeds.

---

### Task 4: Add Evomap And Draft Generation Workflow

**Files:**
- Create: `src/lib/evomap.ts`
- Create: `src/lib/google-drive.ts`
- Create: `src/lib/workflow.ts`
- Create: `src/app/api/drafts/route.ts`
- Create: `src/test/workflow.test.ts`
- Modify: `src/lib/db.ts`

**Interfaces:**
- Consumes stored Drive connection, Drive folder setting, upload history, `parseMetadataResponse`.
- Produces `createUploadDraft(): Promise<UploadDraftRow>`.
- Produces `POST /api/drafts` returning `{ draft }`.

- [ ] **Step 1: Write workflow tests with injected dependencies**

Create `src/test/workflow.test.ts` with tests proving:

- It rejects when Drive is not connected.
- It rejects when no folder is saved.
- It rejects when all files are uploaded.
- It creates a draft with generated metadata when one unused video exists.

Use dependency injection instead of live Google/Evomap calls.

- [ ] **Step 2: Implement Evomap client**

Send a chat-completions compatible request to `${EVOMAP_BASE_URL}/v1/chat/completions` after normalizing duplicate slashes. Use model `EVOMAP_MODEL`, bearer token `EVOMAP_API_KEY`, and ask for strict JSON. Parse the returned content with `parseMetadataResponse`.

- [ ] **Step 3: Implement Drive listing**

Use `googleapis` Drive v3 with the stored Drive OAuth token. Query files where the configured folder is a parent, trashed is false, and MIME type starts with `video/`. Return file ID, name, MIME type, and size.

- [ ] **Step 4: Implement draft API**

`POST /api/drafts` calls `createUploadDraft`, stores a pending draft, and returns it. Duplicate clicks should be handled by disabling the UI and by server-side status checks.

- [ ] **Step 5: Verify**

Run: `npm test`

Expected: utility and workflow tests pass.

Run: `npm run build`

Expected: app builds successfully.

- [ ] **Step 6: Commit**

Run:

```bash
git add src/lib src/app/api/drafts src/test
git commit -m "feat: generate reviewed upload drafts"
```

Expected: commit succeeds.

---

### Task 5: Add YouTube Publish Workflow

**Files:**
- Create: `src/lib/youtube.ts`
- Create: `src/app/api/drafts/[id]/publish/route.ts`
- Create: `src/test/publish.test.ts`
- Modify: `src/lib/google-drive.ts`
- Modify: `src/lib/workflow.ts`
- Modify: `src/lib/db.ts`

**Interfaces:**
- Consumes a pending draft and edited metadata.
- Produces `publishDraft(draftId: number, input: PublishInput): Promise<UploadHistoryRow>`.
- Produces `POST /api/drafts/:id/publish` returning `{ upload }`.

- [ ] **Step 1: Write publish workflow tests with injected dependencies**

Create `src/test/publish.test.ts` with tests proving:

- Missing draft ID returns a known error.
- Already published draft cannot be republished.
- Successful publish writes upload history and marks the draft as published.

- [ ] **Step 2: Implement Drive download stream helper**

Use Drive v3 `files.get({ fileId, alt: "media" }, { responseType: "stream" })` and return a readable stream for YouTube upload.

- [ ] **Step 3: Implement YouTube uploader**

Use `google.youtube("v3").videos.insert` with:

```ts
part: ["snippet", "status"],
requestBody: {
  snippet: { title, description, tags },
  status: { privacyStatus: "public", selfDeclaredMadeForKids: false }
}
```

Set `media.body` to the Drive download stream.

- [ ] **Step 4: Implement publish API**

`POST /api/drafts/[id]/publish` accepts edited `{ title, description, tags }`, validates non-empty title and description, publishes publicly, writes history, and returns the YouTube URL.

- [ ] **Step 5: Verify**

Run: `npm test`

Expected: all workflow tests pass.

Run: `npm run build`

Expected: build succeeds.

- [ ] **Step 6: Commit**

Run:

```bash
git add src/lib src/app/api/drafts src/test
git commit -m "feat: publish reviewed drafts to YouTube"
```

Expected: commit succeeds.

---

### Task 6: Build The Professional Dashboard UI

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Consumes `/api/status`, `/api/settings`, `/api/drafts`, and `/api/drafts/:id/publish`.
- Produces the complete local dashboard at `/`.

- [ ] **Step 1: Replace the first app shell with a client dashboard**

Implement a client component that:

- Shows readiness statuses for Drive, YouTube, folder, and Evomap.
- Links to `/api/auth/drive/start` and `/api/auth/youtube/start`.
- Saves Drive folder URL/ID via `/api/settings`.
- Creates a draft via `/api/drafts`.
- Shows editable title, description, and comma-separated tags.
- Publishes via `/api/drafts/:id/publish`.
- Shows recent upload history with YouTube links.

- [ ] **Step 2: Add polished responsive styling**

Use dashboard-focused CSS with fixed control sizing, accessible contrast, transitions, progress states, and responsive grid behavior. Avoid nested cards, decorative orbs, oversized marketing hero sections, and one-hue-only color palettes.

- [ ] **Step 3: Verify UI build**

Run: `npm run build`

Expected: route `/` compiles successfully.

- [ ] **Step 4: Commit**

Run:

```bash
git add src/app/page.tsx src/app/globals.css
git commit -m "feat: build creator dashboard UI"
```

Expected: commit succeeds.

---

### Task 7: Final Verification And Local Run

**Files:**
- Modify: `README.md`

**Interfaces:**
- Produces setup instructions, redirect URIs, and local run commands.

- [ ] **Step 1: Add README**

Create `README.md` with:

- Required Google Cloud APIs: Google Drive API and YouTube Data API v3.
- OAuth redirect URIs.
- `.env` setup.
- `npm install`, `npm run dev`, `npm test`, `npm run build`.
- Note that videos publish publicly only after **Confirm Publish**.

- [ ] **Step 2: Run full verification**

Run: `npm test`

Expected: all tests pass.

Run: `npm run build`

Expected: production build succeeds.

- [ ] **Step 3: Start local dev server**

Run: `npm run dev`

Expected: app is available at `http://localhost:3000`.

- [ ] **Step 4: Commit**

Run:

```bash
git add README.md
git commit -m "docs: add local setup instructions"
```

Expected: commit succeeds.
