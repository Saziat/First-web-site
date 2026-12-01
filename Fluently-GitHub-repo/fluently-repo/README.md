# Fluently - IELTS planner + Dania speaking partner

Login, free trial + bKash/Nagad/bank subscription, admin panel, notifications, live voice (Gemini).
Data lives in **your Google Sheet**; the app runs for free on **Render**, deployed from this **GitHub** repo.

> GitHub itself cannot run this app (GitHub Pages only shows static files; login, admin, payments and the
> voice WebSocket need a server). So: **code on GitHub (free) -> Render builds and runs it from GitHub (free).**

## Deploy (about 15 minutes)

### 1. Google Sheet (the database)
1. New Google Sheet -> Extensions -> Apps Script -> paste `apps-script/Code.gs`.
2. At the top set `API_SECRET` to a long random text you invent. Remember it.
3. Deploy -> New deployment -> Web app -> Execute as **Me**, access **Anyone** -> copy the `/exec` URL.

### 2. Put the code on GitHub
Easiest: install **GitHub Desktop** -> File -> Add local repository (the unzipped folder) -> Publish repository (choose **Private**).
(Web upload also works: "Add file -> Upload files", at most 100 files at a time. This repo has ~80.)

### 3. Render (the free server)
1. render.com -> sign up with GitHub (no card needed).
2. **New -> Blueprint** -> select this repository -> it reads `render.yaml`.
3. Render asks for four values:
   | name | what to enter |
   |---|---|
   | `APPS_SCRIPT_URL` | the `/exec` URL from step 1 |
   | `SHEET_SECRET` | the same `API_SECRET` text from step 1 |
   | `ADMIN_PASSWORD` | **your own** admin password (min 6 characters) |
   | `GEMINI_API_KEY` | your Gemini key (optional, can be added later in the admin panel) |
4. **Apply**. Wait for the build (3-5 min). Your site is `https://fluently-xxxx.onrender.com`.

### 4. First login
Open the site -> username `SRH_Hacker` and the `ADMIN_PASSWORD` you chose -> **Admin -> Settings -> System check -> Run check**.
Then fill **Billing** (prices, bKash/Nagad/bank), **Contact**, **Branding** (upload the logo), **Gemini API keys**.

### 5. Keep it awake (important on the free plan)
Render **puts a free app to sleep after 15 minutes without visitors**; the next visitor waits about a minute.
Fix: a free pinger (UptimeRobot or cron-job.org) opening `https://YOUR-SITE.onrender.com/api/health` every 5-10 minutes.
One always-awake service uses about 720 of the 750 free hours per month, so it fits.

## Why the app keeps its settings although the free disk is wiped
Render's free disk is erased on every restart / sleep / deploy. The app therefore saves its own settings
(Gemini keys, prices, logo, messages, login sessions) **encrypted in the sheet's "Settings" tab** and restores them at start.
Check it any time: Admin -> Settings -> System check -> "Settings backup".

## Updating the app
Change code -> commit and push on GitHub -> Render redeploys automatically. Nothing is lost (settings come back from the sheet).
If a new version changes `apps-script/Code.gs`, paste it into Apps Script and **Deploy -> Manage deployments -> New version**.

## Limits (honest)
- Free means: sleeps when idle, ~1 minute wake-up, 750 hours / month, Render may restart it any time, and its free terms can change.
- Google Sheet is a spreadsheet, not a fast database: fine for hundreds to a few thousand users using the app at once.
- Other hosts: `Dockerfile` is included (Google Cloud Run, Koyeb, Fly.io). Always set the same variables.
- Android app: after the site is live, use pwabuilder.com with your site URL (see `HOSTING-GUIDE.md`).

More details (admin panel, billing, devices, notifications): `HOSTING-GUIDE.md`.
