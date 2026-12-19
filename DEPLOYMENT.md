# CivicSense Production Deployment Guide (Vercel + Render)

## Repository Structure (Verified)
- **Root (`/`):** Monorepo scripts (`npm run dev`, `npm run build`, `npm test`) + [render.yaml](./render.yaml)
- **Backend (`server/`):** Express 4 + TypeScript + `node:sqlite` + Multer + `@google/generative-ai`
  - Build: `npm install --include=dev && npm run build` (`tsc` → `dist/server.js`)
  - Start: `npm start` (`node dist/server.js`, listens on `0.0.0.0:${PORT || 5000}`)
  - Health Check: `GET /health`
- **Frontend (`client/`):** React 19 + TypeScript + Vite 6 + Tailwind v4 + Leaflet + Recharts
  - Build: `npm install && npm run build` (`tsc -b && vite build` → `dist/`)
  - SPA Rewrite: [client/vercel.json](./client/vercel.json) & [client/public/_redirects](./client/public/_redirects)

## Prerequisites
- **Node.js 24+** on Render (`NODE_VERSION=24` set in `render.yaml`) — required for built-in `node:sqlite`.
- GitHub repo pushed: `https://github.com/prasadsuryawanshi185-crypto/visionCivic1.0.git`

---

## Storage Recommendation (Important — Avoid Ephemeral Data Loss!)
CivicSense currently stores data in **SQLite (`civicsense.db` in WAL mode)** and uploaded photos in **local disk (`uploads/`)**.
- **Do NOT deploy to Render Free Tier without persistent storage** if you need submitted complaints/uploads to survive restarts — Render Free disks are **ephemeral** and wipe on every redeploy/restart.
- **Simplest Reliable Hackathon Option (Recommended):**
  Use **Render Starter Web Service + 1 GB Persistent Disk** mounted at `/var/data`, configured automatically by [render.yaml](./render.yaml):
  - `DATA_DIR=/var/data/db` → stores `civicsense.db` persistently
  - `UPLOADS_DIR=/var/data/uploads` → stores uploaded images persistently
- **Zero-Cost Alternative (If Free Tier Only):** Keep the demo stable using the seeded dataset + **Reset Demo Data** button before judging, and plan to migrate SQLite → PostgreSQL/Neon/Supabase and uploads → Cloudinary/R2/GCS for long-term persistence.

---

## Step 1: Deploy Backend on Render
1. Go to [render.com](https://render.com) → Sign in with GitHub.
2. Click **New + → Blueprint** (recommended — auto-reads `render.yaml`) **OR** **New + → Web Service** and select `prasadsuryawanshi185-crypto/visionCivic1.0`.
3. If creating manually (without Blueprint):
   - **Root Directory:** `server`
   - **Runtime:** `Node`
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
   - **Plan:** `Starter` (required for Persistent Disk)
   - **Persistent Disk:** Name `civicsense-storage`, Mount Path `/var/data`, Size `1 GB`
4. Add Backend Environment Variables in Render **Environment**:
   | Variable | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `NODE_VERSION` | `24` |
   | `DATA_DIR` | `/var/data/db` |
   | `UPLOADS_DIR` | `/var/data/uploads` |
   | `GEMINI_MODEL` | `gemini-3.8-flash` |
   | `GEMINI_API_KEY` | *(your Google AI Studio key — rotated if shared previously)* |
   | `JWT_SECRET` | *(click Generate or paste a strong 32+ char secret)* |
   | `CLIENT_ORIGIN` | *(add after Step 2, e.g. `https://<your-vercel-app>.vercel.app`)* |
5. Click **Create / Deploy**. Wait for status **Live**.
6. Verify: open `https://<your-render-service>.onrender.com/health` and confirm `"status": "online"` and `"geminiConfigured": true`.

---

## Step 2: Deploy Frontend on Vercel
1. Go to [vercel.com](https://vercel.com) → Sign in with GitHub.
2. Click **Add New → Project** → Import `prasadsuryawanshi185-crypto/visionCivic1.0`.
3. Configure Project Settings:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `client`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add Environment Variable:
   | Variable | Value |
   |---|---|
   | `VITE_API_URL` | `https://<your-render-service>.onrender.com/api` *(include `/api`, no trailing slash)* |
5. Click **Deploy**.
6. Copy the live Vercel URL (`https://<your-vercel-app>.vercel.app`) and paste it into Render's **`CLIENT_ORIGIN`** env var (triggers a quick backend redeploy if needed).

---

## Step 3: Post-Deployment Verification Checklist
- [ ] Frontend loads cleanly at your Vercel URL (no 404 on deep routes like `/authority/copilot` or `/issues/CIV-1042`).
- [ ] Backend `GET /health` returns `"status": "online"`, `"environment": "production"`, `"geminiConfigured": true`.
- [ ] Login works with demo accounts & new citizen registration works.
- [ ] Complaint submission + image upload persists across a browser refresh and renders via `<render-url>/uploads/...`.
- [ ] Gemini Vision classification, before/after comparison, and AI Copilot return live responses (`isDemoMode: false`).
- [ ] OpenStreetMap Leaflet tiles and Recharts graphs load without console errors.
- [ ] Public transparency dashboard (`/transparency`), Authority (`/authority`), Citizen (`/citizen`), and Contractor (`/contractor`) load real backend data.

---

### SQLite Backup & Local Upload Storage Limitations
- **WAL Mode:** `civicsense.db` runs in `PRAGMA journal_mode = WAL;` for safe concurrent reads during writes.
- **Online Backup:** `sqlite3 /var/data/db/civicsense.db ".backup '/backups/civicsense-$(date +%F).db'"`
- **Cold Backup:** Stop the service, copy `/var/data/db/civicsense.db*` and `/var/data/uploads/`.
- **Single-Instance Limit:** SQLite suits a single-node pilot; multi-replica scaling requires PostgreSQL/PostGIS + object storage (GCS/S3/R2).

### Production Security Checklist
- [ ] Rotate `GEMINI_API_KEY` if previously shared in chat/logs.
- [ ] Strong `JWT_SECRET` set in Render.
- [ ] `CLIENT_ORIGIN` restricted to your exact Vercel domain.
- [ ] HTTPS enabled (automatic on Vercel & Render).
- [ ] Guard or disable `/api/admin/reset-demo` before public municipal launch.

### Known Prototype Limitations
- **Predictive Risk Heuristic:** Transparent rule-based scoring over complaints + weather (not a trained ML model).
- **Historical Trend Baseline:** May–Aug entries in `resolutionTrend` are baseline demo values; September and all KPIs/health/scorecards/clusters/risks come live from SQLite.
- **Budgets & Weather Scenarios:** Budgets are simulated; weather supports live Open-Meteo sync + labeled demo scenarios.
- **Emergency Alternate Routing:** Obstruction warning only (no paid turn-by-turn routing API connected).
- **Password Reset Email:** Demo token returned in JSON (no SMTP provider configured).
- **Browser APIs:** Microphone Web Speech (EN/HI/MR), geolocation prompts, and offline reconnect sync should be checked on your presentation laptop/browser.
