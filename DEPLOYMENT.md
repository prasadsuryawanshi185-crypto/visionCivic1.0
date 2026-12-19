# CivicSense Deployment Guide

## Prerequisites
- **Node.js 22.5+ or 24+** (required for built-in `node:sqlite`)
- Optional: Google Gemini API key (`GEMINI_API_KEY`) for live Vision & Copilot inference

---

## 1. Backend Deployment (Render / Railway / Fly.io)

1. Point the service root directory to `server/`.
2. **Build Command:** `npm install && npm run build`
3. **Start Command:** `npm start`
4. **Environment Variables:**
   | Variable | Required | Description |
   |---|---|---|
   | `NODE_ENV` | Yes | `production` |
   | `PORT` | Auto | Provided by host (default `5000`) |
   | `JWT_SECRET` | **Yes** | Strong random 32+ char secret (never reuse dev default) |
   | `CLIENT_ORIGIN` | **Yes** | Deployed frontend URL (e.g. `https://civicsense.vercel.app`) |
   | `GEMINI_API_KEY` | Optional | Enables live `gemini-2.0-flash` Vision & Copilot (labeled demo fallback otherwise) |
5. **Persistent Disk (Important):** Mount a persistent volume to `server/data` (for `civicsense.db`, `.db-wal`, `.db-shm`) and `server/uploads` (for uploaded images), or data resets on container redeploy.
6. Verify deployment via `GET /health` → `{ "status": "online", "database": "sqlite (node:sqlite)" }`.

### SQLite Backup & Local Upload Storage Limitations
- **Why WAL Mode:** `civicsense.db` runs in `PRAGMA journal_mode = WAL;` for safe concurrent reads during writes. Never copy only `civicsense.db` while the server is actively writing without flushing/snapshotting.
- **Safe Backup Procedure:**
  - *Using SQLite CLI (recommended, online-safe):*
    ```bash
    sqlite3 server/data/civicsense.db ".backup '/backups/civicsense-$(date +%F).db'"
    ```
  - *Cold backup:* Stop the Node server, then copy `server/data/civicsense.db*` and `server/uploads/`.
  - *Restore:* Stop the server, replace `server/data/civicsense.db`, remove stale `-wal`/`-shm` files, and restart.
- **Single-Instance & File Upload Limitations:**
  - SQLite suits a single-node hackathon or municipal pilot server; multi-replica horizontal scaling requires migrating to PostgreSQL/PostGIS.
  - Local `uploads/` files are served from disk (`10MB` max, MIME-filtered for JPG/PNG/WEBP/GIF). For multi-instance deployments or CDN caching, move uploads to GCS/S3/R2 and store signed/public object URLs instead.

---

## 2. Frontend Deployment (Vercel / Netlify)

1. Point the project root directory to `client/`.
2. **Build Command:** `npm run build`
3. **Output Directory:** `dist`
4. **Environment Variable:**
   - `VITE_API_URL=https://<your-backend-domain>/api`
5. **SPA Rewrites:** Add a rewrite so deep routes (`/authority/copilot`, `/issues/CIV-1042`, etc.) serve `index.html`:
   - **Vercel (`client/vercel.json`):** `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }`
   - **Netlify (`client/public/_redirects`):** `/* /index.html 200`

---

## 3. Production Security Checklist
- [ ] Set a strong `JWT_SECRET` (rotate if compromised).
- [ ] Restrict `CLIENT_ORIGIN` to the exact production frontend domain.
- [ ] Serve behind HTTPS only.
- [ ] Disable or guard `/api/admin/reset-demo` before real public municipal rollout.
- [ ] Replace local `uploads/` disk storage with object storage (GCS / S3) for horizontal scaling.
- [ ] Add SMTP email provider (`nodemailer` / Resend) for email notifications and password resets.

---

## 4. Known Prototype Limitations
- **AI Demo Fallback:** When `GEMINI_API_KEY` is unset, Gemini Vision, before/after comparison, and AI Copilot use clearly labeled deterministic fallback engines.
- **Predictive Risk Heuristic:** Uses transparent rule-based calculations over historical complaints + weather rather than a trained/validated ML forecasting model.
- **Historical Trend Baseline:** May–Aug entries in `resolutionTrend` on `DashboardStats` are baseline demo figures; September and all ward health, contractor, cluster, priority, and risk metrics are computed live from SQLite.
- **Budgets & Weather Scenarios:** Municipal budgets are simulated demo data; weather supports both live Open-Meteo telemetry and labeled demo scenarios.
- **Turn-by-Turn Alternate Routing:** Emergency Route Protection identifies nearby hospital/fire-station obstructions within `1.5km` and advises control-room rerouting, without integrating a paid turn-by-turn routing engine.
- **Password Reset Email:** Returns a demo reset token in JSON instead of dispatching SMTP email.
- **Browser APIs:** Web Speech voice reporting (EN/HI/MR), geolocation prompts, and responsive mobile layouts require manual browser/device testing.
