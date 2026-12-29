# Google Sheets Setup Guide (~2 Minutes, Guided Direct OAuth)

**Fitness 4 Fun** (default challenge: **Welcome 2027 Fitness Challenge**) connects directly to the **Google Sheets API v4** from your browser using **Google Identity Services (OAuth)** — zero backend servers, zero scripts to deploy, and free for personal use.

Once a one-time OAuth Client ID is added, first-time setup is a single tap right on the welcome screen: **`Sign in with Google & Set Up Sheet`**.

---

## Step 1: One-Time Google Cloud Setup (~2 Minutes, Click-Only)

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a new project (for example, **`Fitness 4 Fun`**).
2. **Enable the Google Sheets API:**
   - Go to **APIs & Services → Library**.
   - Search for **Google Sheets API**, select it, and click **Enable**.
3. **Configure the OAuth Consent Screen:**
   - Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Overview / Audience**).
   - Choose **External** and enter an app name such as **`Fitness 4 Fun`** plus your support/developer email.
   - Under **Test users**, add **your own Google email** along with **Rudra's and Anu's Google emails** (and any extra participants you plan to invite).
   - Keep the app in **Testing** mode — no Google verification review is required for private use with Test Users!
4. **Create an OAuth Client ID:**
   - Go to **APIs & Services → Credentials → + Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Under **Authorized JavaScript origins**, add:
     - `https://casinaroyale.github.io` *(your live GitHub Pages origin — no repo path or trailing slash; replace with `https://<your-username>.github.io` if self-hosting on another account)*
     - `http://localhost:8080` *(for local preview)*
   - *(Authorized redirect URIs can be left blank.)*
   - Click **Create** and copy the generated **Client ID** (looks like `1234567890-xxxx.apps.googleusercontent.com`).

---

## Step 2: Add Your Client ID (Two Easy Options)

- **Option A — Bake it into [`js/config.js`](./js/config.js) (recommended for GitHub Pages):**
  Paste your Client ID into `APP_CONFIG.googleClientId` and push so nobody ever has to type it in the browser:
  ```js
  export const APP_CONFIG = {
    googleClientId: 'YOUR_CLIENT_ID.apps.googleusercontent.com',
    defaultSheetId: 'YOUR_DEFAULT_SHEET_ID',
    sheetsApiBaseUrl: ''
  };
  ```
- **Option B — Paste it once right on the welcome screen:**
  If `googleClientId` isn't baked into `js/config.js`, a single compact **Google OAuth Client ID** field appears right above the **`Sign in with Google & Set Up Sheet`** button on Setup. Paste it once and it saves automatically.

---

## Step 3: 1-Click Guided Setup (Rudra / First-Time Host)

1. Open the app at **[https://casinaroyale.github.io/fitness-4-fun/](https://casinaroyale.github.io/fitness-4-fun/)** (or `http://localhost:8080` locally).
2. On the **Setup** welcome screen, click **`Sign in with Google & Set Up Sheet`**.
   - Approve Google Sheets access in the Google popup.
   - The app automatically creates a private Google Spreadsheet in your Google Drive (seeded with Rudra & Anu and completely **blank** target cells — zero default numbers!) and connects it automatically.
   - No need to open the hidden Admin Console or copy/paste raw Sheet IDs just to get started.
3. The card switches to green: **`✓ Connected to your private Google Sheet`**.

*(Already have a challenge spreadsheet? Expand **Already have a Sheet? Link existing Sheet** right below the button to paste its Google Sheets URL or ID.)*

> **Auto-created tabs inside your Google Sheet:**
> - **`Settings`** (`Key | Value`: `challengeTitle`, `startDate` — note that **Day 1 Start Date** fills automatically in your local timezone on the very first logged rep!)
> - **`Participants`** (`Id | Name | ColorIndex | PushupsTarget | PullupsTarget | SquatsTarget | Order`)
> - **`Logs`** (`Day | ParticipantId | Pushups | Pullups | Squats | UpdatedAt`)

---

## Step 4: Share with Anu (and Any Extra Participants)

From the green **`✓ Connected to your private Google Sheet`** card on Setup:

1. Click **`Open & Share Sheet in Drive ↗`** → in Google Sheets/Drive, click **Share** and add **Anu** (and any other participants) with **Editor** access.
2. Back in the app, click **`Copy App Link to Share`** (copies the pre-linked `?sheet=...` URL) and send it to Anu.
3. When Anu opens that link on her phone or laptop:
   - The app recognizes the shared Sheet automatically and shows **`Sign in with Google to Sync`**.
   - She taps **`Sign in with Google to Sync`** once — no duplicate spreadsheet is created, her phone syncs straight to your shared Sheet, and she can enter her own daily targets!

---

## Optional: Switching the Active Sheet & Diagnostics (Hidden Admin Console)

Want to point your browser at a different Google Sheet, create a brand-new sheet, or run round-trip sync diagnostics?

- Open the **Hidden Admin Console** by rapidly tapping or clicking the **`Fitness 4 Fun · ...`** subtitle in the top-left header **5 times within 2.5 seconds** (or pressing **`Ctrl+Shift+A`** / **`Cmd+Shift+A`**).
- From there you can paste any Google Sheet ID/URL and click **`Use This Sheet`**, click **`+ Create New Sheet`**, click **`Reset to Default`**, run the **Live Round-Trip Test**, seed sample days, preview celebrations, clear logs, and inspect live API sync logs. Sheet overrides apply only to your browser.

---

## Quick Troubleshooting

- **`redirect_uri_mismatch` or `origin_mismatch` on Sign-In:** Check **Authorized JavaScript origins** in Google Cloud Console. Use the bare origin (`https://casinaroyale.github.io` or `http://localhost:8080`) with no path (`/fitness-4-fun`) and no trailing slash.
- **"Access blocked: app has not completed Google verification":** Confirm the Google account signing in is added under **OAuth consent screen → Test users**.
- **HTTP 403 when syncing:** Make sure the signed-in Google account has **Editor** permission on the shared Google Sheet in Google Drive.
- **Session expired (`Sign-in Needed`):** Google OAuth tokens expire after ~1 hour for security. Tap **Sign in with Google** again to refresh — any offline queued reps sync automatically.
- **Manual edits in Sheets:** Keep unconfigured target cells blank (not `0`); blank cells parse cleanly as `null` in the app.
