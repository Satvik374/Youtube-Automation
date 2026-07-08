# YouTube Shorts Automation Design

## Goal

Build a local website that helps the user publish pre-made YouTube Shorts stored in Google Drive. The app connects to a Google Drive account and a separate YouTube account, chooses a random unused video from a configured Drive folder, generates improved metadata with Evomap, shows a preview for review, and uploads the video publicly only after confirmation.

## Scope

This first version is a local app hosted at `http://localhost:3000`. It does not run a daily background scheduler. Uploading starts only when the user clicks a button in the website.

The app prevents duplicate uploads by storing a local history of Drive file IDs that have already been published.

## Redirect URIs

The Google Cloud OAuth client must include these authorized redirect URIs:

```text
http://localhost:3000/api/auth/drive/callback
http://localhost:3000/api/auth/youtube/callback
```

## Architecture

Use Next.js as a full-stack local web app:

- App Router pages and components for the dashboard UI.
- API routes for OAuth, settings, draft generation, and YouTube publishing.
- SQLite for local persistent state.
- Environment variables for secrets and provider configuration.

The app stores OAuth tokens locally in SQLite. Drive and YouTube are connected separately so the user can authorize different Google accounts for each service.

## Environment Configuration

Required `.env` values:

```text
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
EVOMAP_API_KEY=
EVOMAP_BASE_URL=https://api.evomap.ai/
EVOMAP_MODEL=evomap-deepseek-v4-flash
APP_URL=http://localhost:3000
```

Secrets must not be committed. The repository should include `.env.example` with placeholder values.

## OAuth Permissions

Drive authorization requests read-only access sufficient to list and download files from the configured folder.

YouTube authorization requests upload access so the app can publish a public video after the user confirms the generated draft.

Refresh tokens are stored locally so the user does not have to reconnect on every app restart. If token refresh fails, the UI prompts the user to reconnect the affected account.

## Data Model

SQLite tables:

- `connections`: provider name, account email if available, access token, refresh token, expiry, scope, created and updated timestamps.
- `settings`: key-value settings such as the Drive folder ID.
- `upload_drafts`: selected Drive file ID/name, generated title, description, tags, status, error message, timestamps.
- `upload_history`: Drive file ID, Drive file name, YouTube video ID, final title, published URL, published timestamp.

## Upload Flow

1. The dashboard checks readiness for Drive, YouTube, folder settings, and Evomap configuration.
2. User clicks **Generate Upload Draft**.
3. API validates that Drive and YouTube are connected and a folder is saved.
4. API parses the Drive folder URL or raw folder ID.
5. API lists video files in the folder.
6. API removes files already present in `upload_history`.
7. API randomly selects one unused video.
8. API sends the selected file name to Evomap and asks for YouTube Shorts metadata.
9. API stores a local draft and returns it to the UI.
10. UI shows editable title, description, and tags.
11. User clicks **Confirm Publish**.
12. API downloads or streams the Drive video and uploads it to YouTube as `public`.
13. API records the uploaded Drive file and YouTube video in `upload_history`.
14. UI shows the published YouTube URL and updates recent upload history.

## Evomap Metadata Generation

The metadata prompt asks Evomap to produce valid JSON containing:

- `title`: an engaging YouTube Shorts title based on the file name.
- `description`: a concise public description with relevant keywords.
- `tags`: an array of relevant tags.

The API validates the response and falls back to conservative metadata if the response is malformed.

## UI/UX

The first screen is the working dashboard, not a marketing landing page.

Primary areas:

- Top readiness/status bar for Drive, YouTube, Drive folder, and Evomap.
- Connection panel with separate **Connect Drive** and **Connect YouTube** actions.
- Folder settings panel for a Google Drive folder URL or ID.
- Main upload workspace with **Generate Upload Draft**.
- Draft preview/editor with title, description, and tags.
- **Confirm Publish** action that clearly indicates the video will be public.
- Recent uploads table with YouTube links.

Visual style:

- Professional creator-operations dashboard.
- Clean, high-contrast, practical layout.
- Smooth panel transitions, loading states, progress steps, hover effects, and success feedback.
- Responsive layout with no overlapping text or controls on desktop or mobile.

## Error Handling

The app shows clear user-facing errors for:

- Missing environment variables.
- Drive or YouTube not connected.
- Invalid Drive folder URL or ID.
- Empty Drive folder.
- No unused videos remaining.
- Expired or revoked OAuth credentials.
- Evomap API failure.
- Malformed AI metadata response.
- YouTube upload failure.
- Duplicate button submissions.

## Testing And Verification

Implementation should verify:

- App starts locally at `http://localhost:3000`.
- OAuth URLs use the two redirect URIs.
- Folder URL and raw ID parsing work.
- Random file selection excludes previous uploads.
- Evomap response parsing works for valid and malformed responses.
- Draft creation persists to SQLite.
- Confirm publish requires an existing draft.
- Successful publish writes upload history.
- UI renders cleanly on desktop and mobile.

## Out Of Scope For First Version

- Daily automatic scheduling.
- Cloud deployment.
- Multi-user accounts.
- Bulk upload queues.
- Thumbnail generation.
- Editing Drive files after upload.
