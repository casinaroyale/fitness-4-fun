# Google Sheets Setup Guide (~2 Minutes, Direct OAuth)

**5-Day Together** talks directly to the **Google Sheets API v4** from your browser using **Google Identity Services (OAuth)** — zero backend servers, zero script copy-pasting, and free for everyday personal use.

You can even create both your **Final Sheet** and an isolated **Test Sandbox Sheet** in a single click from the app.

---

## Step 1: One-Time Google Cloud Setup (~2 Minutes, Click-Only)

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a new project (for example, **`5-Day Together`**).
2. **Enable the Google Sheets API:**
   - Go to **APIs & Services → Library**.
   - Search for **Google Sheets API**, select it, and click **Enable**.
3. **Configure the OAuth Consent Screen:**
   - Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Overview / Audience**).
   - Choose **External** (or **Internal** if everyone shares a Workspace domain) and enter an app name such as **`5-Day Together`** plus your support/developer email.
   - Under **Test users**, add **your own Google email** as well as **Rudra's and Anu's Google emails** (and any extra participants you plan to invite).
   - Keep the app in **Testing** mode — no Google verification review is needed for private use with Test Users!
4. **Create an OAuth Client ID:**
   - Go to **APIs & Services → Credentials → + Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Under **Authorized JavaScript origins**, add:
     - `https://<your-username>.github.io` *(your GitHub Pages origin, with no trailing slash or repo path)*
     - `http://localhost:8080` *(for local preview)*
   - *(Authorized redirect URIs can be left blank.)*
   - Click **Create** and copy the generated **Client ID** (looks like `1234567890-xxxx.apps.googleusercontent.com`).

---

## Step 2: Add Your Client ID

Choose whichever option is easiest:

- **Recommended (pre-configured for everyone on GitHub Pages):** Open [`js/config.js`](./js/config.js) and paste your Client ID into `APP_CONFIG.googleClientId` before pushing to GitHub Pages:
  ```js
  export const APP_CONFIG = {
    googleClientId: 'YOUR_CLIENT_ID.apps.googleusercontent.com',
    defaultProdSheetId: '',
    defaultTestSheetId: '',
    sheetsApiBaseUrl: ''
  };
  ```
- **Or configure right in the browser:** Open the Hidden Admin Console (`5× tap ♥` or `Ctrl/Cmd+Shift+A`) and paste your Client ID into **Google OAuth Client ID**.

---

## Step 3: Create Final & Test Sheets in 1 Click

1. Open **5-Day Together** (on GitHub Pages or `http://localhost:8080`).
2. Open the Hidden Admin Console:
   - Rapidly tap/click the **`♥`** heart icon in the top-left header **5 times within 2.5 seconds**, **or**
   - Press **`Ctrl+Shift+A`** (Windows/Linux) or **`Cmd+Shift+A`** (macOS).
3. Click **Sign in with Google** and approve Google Sheets access.
4. Click **Create Final & Test Sheets (1-Click)**.
   - The app automatically creates **two isolated Google Spreadsheets** in your Google Drive:
     1. **`5-Day Together — Rudra & Anu`** (**Final Sheet**, seeded with Rudra & Anu and completely **blank** target cells — zero default numbers!)
     2. **`5-Day Together — Test Sandbox`** (**Test Backing Sheet**, strictly isolated for Admin E2E testing)
   - Both Spreadsheet IDs are saved automatically, and clickable **Open Final Sheet ↗** and **Open Test Sheet ↗** links appear right in the console.

> **Spreadsheet layout (auto-created):**
> - **`Settings`** (`Key | Value`: `challengeTitle`, `startDate`)
> - **`Participants`** (`Id | Name | ColorIndex | PushupsTarget | PullupsTarget | SquatsTarget | Order`)
> - **`Logs`** (`Day | ParticipantId | Pushups | Pullups | Squats | UpdatedAt`)

*(Prefer using an existing Google Sheet instead? Paste its full Google Sheets URL or bare Spreadsheet ID into **Setup & Sheet → Google Sheet ID or URL** and click **Sync Now** — any missing tabs are created automatically.)*

---

## Step 4: Share with Rudra & Anu

1. Click **Open Final Sheet ↗** (in **Setup & Sheet** or the Admin Console).
2. In Google Drive / Sheets, click **Share** and add **Rudra** and **Anu** (plus any other participants) with **Editor** access.
3. Back in the app's **Setup & Sheet** tab, click **Copy Share Link (`?sheet=...`)** and send them that URL.
   - When they open the link, the app automatically connects to your shared Final Sheet.
   - They simply tap **Sign in with Google**, set their own daily targets, and start logging!

*(If you also want everyone to land on the Final Sheet without a query string, you can optionally copy the Final Spreadsheet ID into `APP_CONFIG.defaultProdSheetId` in [`js/config.js`](./js/config.js).)*

---

## Quick Troubleshooting

- **`redirect_uri_mismatch` or `origin_mismatch` on Sign-In:** Double-check **Authorized JavaScript origins** in Google Cloud Console. Use the bare origin (`https://<username>.github.io` or `http://localhost:8080`) with no path or trailing slash.
- **"Access blocked: app has not completed Google verification":** Make sure the Google account signing in is listed under **OAuth consent screen → Test users**.
- **HTTP 403 when syncing:** Confirm the signed-in Google account has **Editor** permission on the Final Google Sheet in Google Drive.
- **Session expired (`Sign-in Needed`):** Google OAuth access tokens expire after ~1 hour for security. Tap **Sign in with Google** again to refresh silently — any queued offline reps will sync right away.
- **Manual edits in Sheets:** Keep unconfigured target cells blank (not `0`); blank cells parse cleanly as `null` in the app.
