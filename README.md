# Fitness 4 Fun

A warm, pillowy **Tactile Ceramic** zero-build static web app for the **Welcome 2027 Fitness Challenge** (5-day **Pushups, Pullups & Squats**) — designed for **Rudra & Anu** (and ready for any number of participants).

**Live App:** [https://casinaroyale.github.io/fitness-4-fun/](https://casinaroyale.github.io/fitness-4-fun/)

- **Zero-bias onboarding:** First-time participants start with completely blank daily targets so everyone chooses numbers that fit them.
- **Automatic Day 1 Start Date:** No date picker cluttering Setup — `startDate` fills automatically in your local timezone on the very first logged rep, instantly populating calendar dates across Day 1–5 pills and syncing to Google Sheets.
- **1-Click Guided Google Sheet Setup:** On first visit, click **`Sign in with Google & Set Up Sheet`** right on the welcome screen to automatically create and connect your private 5-day spreadsheet via **Google Sheets API v4 + Google Identity Services (OAuth)** — zero backend servers, zero build step, and no hidden menus needed to get started.
- **Instant logging & celebrations:** Tap `+1`, `+5`, `+10`, custom add, `−1`, or click any total to edit directly, with Undo support, rising `+N` chips, golden goal stamps, subtle sound chimes, and 4 celebration tiers.
- **Supportive 5-Day Recap:** Hero poster banner, proportional exercise split bars, filterable SVG daily journey chart, 5×3 consistency stamp grids, non-rivalry badges, and one-click **Save Keepsake PNG** export.

---

## Quick Start (Rudra & Anu)

1. **Open the app:** Visit [https://casinaroyale.github.io/fitness-4-fun/](https://casinaroyale.github.io/fitness-4-fun/).
2. **Sign in with Google:** Tap **`Sign in with Google`** to connect directly to our shared **Welcome 2027 Fitness Challenge** Google Sheet.
3. **Set your own targets & go:** Enter your daily Pushups, Pullups, and Squats targets (leave `0` or blank for any move you're skipping) and tap **Save Targets** → **Start Logging →**!

---

## Local Preview

From this project directory, start a local HTTP server using macOS's built-in Ruby:

```bash
ruby -run -e httpd . -p 8080
```

Then open **http://localhost:8080** in your browser.

---

## Host on GitHub Pages

This repo is already live at **[https://casinaroyale.github.io/fitness-4-fun/](https://casinaroyale.github.io/fitness-4-fun/)**. To host your own fork or update deployment:

1. *(Optional, recommended)* Follow Step 1 of [`GOOGLE_SHEETS_SETUP.md`](./GOOGLE_SHEETS_SETUP.md) to create a Google OAuth Client ID (with Authorized JavaScript Origin `https://casinaroyale.github.io` or `https://<your-username>.github.io`) and paste it into [`js/config.js`](./js/config.js) (`APP_CONFIG.googleClientId`).
2. Push all files from this folder to your repository's `main` branch (keep `.nojekyll` in the root so GitHub Pages serves everything directly).
3. In your GitHub repository, go to **Settings → Pages**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)`
4. Click **Save**, wait ~1 minute, and open `https://<your-username>.github.io/<your-repo>/`.

---

## Hidden Admin Console

Normal users never see an Admin button — first-time setup and daily tracking work completely without it. Whenever you want to switch the active Google Sheet or run diagnostics, open the hidden Admin Console:

- **Touch / Mouse:** Rapidly tap or click the **`Fitness 4 Fun · ...`** subtitle in the top-left header **5 times within 2.5 seconds**.
- **Keyboard:** Press **`Ctrl+Shift+A`** (Windows/Linux) or **`Cmd+Shift+A`** (macOS).
- Press **`Esc`** to close.

Inside the Admin Console:
- **Google Sheet & Auth:** Update your Google OAuth Client ID, sign in/out, paste any Google Sheet ID or URL and click **`Use This Sheet`**, click **`+ Create New Sheet`** to spin up a fresh 3-tab spreadsheet, or click **`Reset to Default`** to return to the configured default Sheet. Overrides apply only to the current browser.
- **Diagnostics & Quick Tools** (operates on the currently active Google Sheet; celebration previews work anytime):
  1. Run Live Round-Trip Test (sentinel write → read-back assertion → restore)
  2. Seed Fresh Day 1 (0 reps)
  3. Seed Near-Goal Day 3 (one tap away from Tier 1 / 2 / 3 celebrations)
  4. Seed Full 5-Day Completion (preview full Recap infographics & PNG export)
  5. Preview Celebration Tiers (Tier 1–4 confetti, audio & banner)
  6. Clear All Logs & Targets (clears Days 1–5 logs, daily targets & auto-filled `startDate`)
- **Sync Inspector:** Live log of the last 20 API requests (`Time`, `Action`, `Status`, `Latency`).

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
│   ├── config.js               # Optional pre-filled OAuth Client ID & default Sheet ID
│   ├── app.js                  # App bootstrap, guided OAuth setup, auto startDate, celebrations & admin triggers
│   ├── state.js                # State model, metrics & per-Sheet cached storage
│   ├── sheetsSync.js           # Direct Google Sheets API v4 + GIS OAuth client & offline queue
│   ├── audio.js                # Subtle Web Audio celebration chimes
│   ├── confetti.js             # Canvas confetti bursts
│   ├── exportCard.js           # Keepsake PNG generator
│   └── views/                  # Tracker, Recap, Setup & hidden Admin Console views
├── GOOGLE_SHEETS_SETUP.md      # ~2-minute Google Cloud OAuth + guided setup guide
└── README.md                   # This guide
```
