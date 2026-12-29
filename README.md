# 5-Day Together

A warm, sunlit, zero-build static web app for a supportive 5-day **Pushups, Pullups & Squats** challenge — designed for **Rudra & Anu** (and ready for any number of participants).

- **Zero-bias onboarding:** First-time participants start with completely blank daily targets so everyone picks goals that fit them.
- **Instant logging & feedback:** Tap `+1`, `+5`, `+10`, custom add, `−1`, or click any total to edit directly, with Undo support, rising `+N` chips, golden goal stamps, subtle sound chimes, and 4 celebration tiers.
- **Supportive 5-Day Recap:** Hero poster banner, proportional exercise split bars, filterable SVG daily journey chart, 5×3 consistency stamp grids, non-rivalry badges, and one-click **Save Keepsake PNG** export.
- **Direct Google Sheets API v4 sync (OAuth):** Sign in with Google, provision isolated **Final** and **Test** spreadsheets in 1 click, sync live with debounced row-safe writes & offline queueing, and share one-click `?sheet=...` links — zero backend servers or build steps required.

---

## Local Preview

From this project directory, start a local HTTP server using macOS's built-in Ruby:

```bash
ruby -run -e httpd . -p 8080
```

Then open **http://localhost:8080** in your browser.

---

## Host for Free on GitHub Pages

1. Create a new GitHub repository (for example, `5-day-together`).
2. *(Optional, recommended for direct Google Sheets sync)* Follow Step 1 of [`GOOGLE_SHEETS_SETUP.md`](./GOOGLE_SHEETS_SETUP.md) to get a Google OAuth Client ID, and paste it into [`js/config.js`](./js/config.js) (`APP_CONFIG.googleClientId`).
3. Push or upload all files from this folder to the `main` branch (keep `.nojekyll` in the root so GitHub Pages serves everything directly).
4. In your repository, go to **Settings → Pages**.
5. Under **Build and deployment**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)`
6. Click **Save**, wait ~1 minute, and open your live URL:
   `https://<your-username>.github.io/<your-repo>/`
7. Open the Hidden Admin Console to create your Final & Test Sheets in 1 click, share the Final Sheet as **Editor** in Google Drive, and send the `?sheet=...` link (see [`GOOGLE_SHEETS_SETUP.md`](./GOOGLE_SHEETS_SETUP.md)).

---

## Hidden Admin E2E Console

Normal users never see an Admin button. To open the hidden Admin & QA Console:

- **Touch / Mouse:** Rapidly tap or click the **`♥`** heart icon in the top-left header **5 times within 2.5 seconds**.
- **Keyboard:** Press **`Ctrl+Shift+A`** (Windows/Linux) or **`Cmd+Shift+A`** (macOS).
- Press **`Esc`** to close.

Inside the Admin Console:
- **1-Step Provisioning & Google Auth:** Configure your **Google OAuth Client ID**, tap **Sign in with Google**, and click **Create Final & Test Sheets (1-Click)** (or create either sheet individually) with clickable **Open Final Sheet ↗** / **Open Test Sheet ↗** links.
- **Backing File Switcher & Isolation:** View your **Final Sheet ID** (read-only) and switch to your **Test Backing Sheet** (`TEST MODE` ribbon appears; Final Sheet data and local storage are strictly untouched).
- **Safety Guardrail:** All 6 write/seed/wipe/round-trip actions are disabled whenever on the **Final Sheet**.
- **6 E2E Test Actions (active in Test Mode):**
  1. Run Live Round-Trip Test (sentinel write → read-back assertion → restore)
  2. Seed Fresh Day 1 (0 reps)
  3. Seed Near-Goal Day 3 (one tap away from Tier 1 / 2 / 3 celebrations)
  4. Seed Full 5-Day Completion (preview full Recap infographics & PNG export)
  5. Preview Celebration Tiers (Tier 1–4 confetti, audio & banner)
  6. Wipe Test Sheet
- **Sync Inspector:** Live log of the last 20 API requests (`Time`, `Env`, `Action`, `Status`, `Latency`).

---

## Mobile Tip: Add to Home Screen

For a fast, full-screen experience during workouts:

- **iPhone / iPad (Safari):** Open your shared `?sheet=...` link → tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome):** Open your shared `?sheet=...` link → tap the **⋮ menu** → **Add to Home screen** / **Install app**.

---

## Project Structure

```text
.
├── index.html                  # App shell + Google Identity Services script
├── .nojekyll                   # Disables Jekyll on GitHub Pages
├── styles/                     # Design tokens, layout & animations
├── js/
│   ├── config.js               # Optional pre-filled OAuth Client ID & default Sheet IDs
│   ├── app.js                  # App bootstrap, routing, OAuth flows, celebrations & admin triggers
│   ├── state.js                # State model, metrics & isolated prod/test storage
│   ├── sheetsSync.js           # Direct Google Sheets API v4 + GIS OAuth client & offline queue
│   ├── audio.js                # Subtle Web Audio celebration chimes
│   ├── confetti.js             # Canvas confetti bursts
│   ├── exportCard.js           # Keepsake PNG generator
│   └── views/                  # Tracker, Recap, Setup & hidden Admin Console views
├── GOOGLE_SHEETS_SETUP.md      # ~2-minute Google Cloud OAuth + 1-click Sheet setup guide
└── README.md                   # This guide
```
