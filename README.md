# YouTube Shorts Automater

Local dashboard for publishing pre-made YouTube Shorts from Google Drive. The app connects a Drive account and a separate YouTube account, picks a random unused video from a saved source Drive folder, generates metadata with Evomap, shows an editable draft, publishes publicly only after **Confirm Publish**, and copies the uploaded short into a second Drive folder.

## Redirect URIs

Add both URLs to the Google OAuth client in Google Cloud Console:

```text
http://localhost:3000/api/auth/drive/callback
http://localhost:3000/api/auth/youtube/callback
```

## Google Cloud Setup

Enable these APIs in the same Google Cloud project as the OAuth client:

- Google Drive API
- YouTube Data API v3

The OAuth consent screen needs these scopes:

```text
https://www.googleapis.com/auth/drive
https://www.googleapis.com/auth/youtube.upload
openid
email
profile
```

## Environment

Copy `.env.example` to `.env` and fill in the values:

```text
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
EVOMAP_API_KEY=your-evomap-api-key
EVOMAP_BASE_URL=https://api.evomap.ai/
EVOMAP_MODEL=evomap-deepseek-v4-flash
APP_URL=http://localhost:3000
```

`.env` is ignored by git. Do not commit OAuth secrets or API keys.

## Run Locally

Install dependencies:

```bash
npm install
```

Start the website:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Use The App

1. Connect Google Drive.
2. Connect YouTube.
3. Paste and save the source Shorts Google Drive folder URL or folder ID.
4. Paste and save the uploaded Shorts Google Drive folder URL or folder ID.
5. Click **Generate Upload Draft**.
6. Review or edit the title, description, and tags.
7. Click **Confirm Publish Publicly**.

The app records uploaded Drive file IDs in local SQLite storage at `data/app.sqlite`, so already uploaded videos are skipped later. After YouTube publish succeeds, the original file stays in the source folder and a copy is saved to the uploaded Shorts folder.

## Verification

Run tests:

```bash
npm test
```

Run a production build:

```bash
npm run build
```

## Notes

- This version is local-only and starts uploads only from the website button.
- API routes refuse cross-site requests and untrusted Host values, and the Google OAuth flow verifies a single-use `state` cookie, so other websites cannot drive the dashboard or connect their own account. Keep `APP_URL` set to the exact origin you open the dashboard on.
- There is no daily scheduler in this version.
- YouTube videos are uploaded with privacy status `public`.
- Publishing claims the draft in SQLite before uploading, so a double-click, a second tab, or a retried request cannot upload the same video twice; the second attempt gets a 409 while the first is running. The claim is a 15-minute lease renewed during the upload, so a crashed publish frees the draft again instead of locking it forever. If a stalled publisher's lease is reclaimed, its late success/failure writes are token-checked and cannot clear the new owner's claim or reopen the draft to a third upload. A Drive file already in upload history is refused even from a different draft.
- If OAuth fails after changing scopes or redirect URIs, disconnect and reconnect the affected account from the dashboard.
