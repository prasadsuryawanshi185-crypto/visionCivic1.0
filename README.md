# CivicSense — AI-Powered Smart Civic Infrastructure Monitoring & Predictive Management Platform

CivicSense transforms the original CivicAI repository into a complete, full-stack GovTech prototype covering all six lifecycle stages:

**REPORT → DETECT → PRIORITIZE → PREDICT → REPAIR → VERIFY**

---

## Architecture Overview

- **Frontend (`client/`):** React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7, Leaflet + OpenStreetMap, Recharts, Lucide React
- **Backend (`server/`):** Node.js, Express 4, TypeScript, Multer (image upload validation), `bcryptjs`, `jsonwebtoken`, `express-rate-limit`, `zod`, `@google/generative-ai`
- **Database:** Embedded relational **SQLite** via Node built-in `node:sqlite` (`server/data/civicsense.db`) with WAL mode, foreign keys, indexes, and automatic seed data (zero external database setup required)
- **Weather:** Live **Open-Meteo** API integration with clearly labeled simulated rainfall scenarios (`NORMAL`, `HEAVY_RAIN`, `MONSOON_ALERT`, `HEATWAVE`, `WINTER_FOG`)
- **AI Services:** Google Gemini Vision (`gemini-2.0-flash`) for image classification, before/after comparison, vehicle-camera draft detection, and data-grounded AI Copilot — with clearly labeled demo fallbacks whenever `GEMINI_API_KEY` is unconfigured

---

## Demo Accounts (Seeded in SQLite)

| Role | Email | Password | Portal |
|---|---|---|---|
| **Citizen** | `citizen@civicsense.demo` | `Citizen@123` | `/citizen` |
| **Municipal Authority** | `authority@civicsense.demo` | `Authority@123` | `/authority` |
| **Contractor** | `contractor@civicsense.demo` | `Contractor@123` | `/contractor` |
| **Public Viewer** | `public@civicsense.demo` | `Public@123` | `/transparency` |

The login page (`/login`) also provides 1-click demo login buttons for instant switching.

---

## Local Setup & Run

Requires **Node.js 22.5+ / 24+** (uses built-in `node:sqlite`).

1. Install dependencies:
   ```bash
   npm install
   npm install --prefix server
   npm install --prefix client
   ```
2. Configure environment (optional — works in demo fallback mode without keys):
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
   Set `GEMINI_API_KEY` and a strong `JWT_SECRET` in `server/.env` to enable live Gemini Vision & Copilot.
3. Run both backend (`:5000`) and frontend (`:5173`):
   ```bash
   npm run dev
   ```
4. Build both for production:
   ```bash
   npm run build
   ```

---

## Implemented Portals & Features

### Public Website
- `/` — Landing page with live SQLite telemetry & 6-stage lifecycle
- `/about`, `/features`, `/how-it-works` — Architecture, capabilities & honest prototype boundaries
- `/transparency` — Privacy-safe public transparency dashboard (no citizen PII exposed), ward comparison charts & simulated budget utilization
- `/map` — Interactive OpenStreetMap issue map with hospitals, fire stations, schools & flood zones
- `/login`, `/register`, `/forgot-password` — JWT auth with bcrypt hashing & demo reset-token flow

### Citizen Portal
- `/citizen` — Dashboard with complaint summary, credits, badges & offline draft indicator
- `/citizen/report` — Multi-step wizard: multi-image upload + previews, preset demo images, browser GPS + Leaflet pin picker + Nominatim reverse geocoding, voice-to-text (English / Hindi / Marathi), editable Gemini Vision suggestions, live 8-factor priority preview, duplicate/repeat-failure detection, and offline draft save + retry sync
- `/citizen/complaints`, `/citizen/notifications`, `/citizen/credits` (leaderboard + reward history), `/citizen/profile`

### Municipal Authority Portal
- `/authority` — Command Overview (KPIs, multi-layer map, priority queue, sector health, analytics charts)
- `/authority/complaints` — Searchable, filterable table, CSV export, assign dept/contractor modal, confirm vehicle-camera drafts
- `/authority/priority` — Dynamic 8-factor priority queue with individual score bars
- `/authority/map` — Live city GIS map
- `/authority/intelligence`, `/authority/predictive`, `/authority/root-cause`, `/authority/clusters` — Rule-based predictive failure risks, seasonal forecasts, SVG dependency graph (confirmed vs suspected), duplicate & repeat-failure clusters, unresolved hotspots, emergency route protection, public/news signal submission, and vehicle camera draft detector
- `/authority/monsoon` — Live Open-Meteo sync + scenario switcher + flood basin map
- `/authority/wards` — Ward health scorecards with visible scoring formula & comparison charts
- `/authority/departments`, `/authority/contractors` (scorecards + warranties), `/authority/verification` (before/after + human approve/reopen), `/authority/escalations` (4-level SLA ladder), `/authority/budget` (simulated expenditure tracker), `/authority/calendar` (list + grid views), `/authority/copilot` (data-grounded AI chat), `/authority/analytics` (status breakdown, audit log & reset demo data)

### Contractor Portal
- `/contractor`, `/contractor/orders`, `/contractor/progress`, `/contractor/upload`, `/contractor/warranties`, `/contractor/scorecard`

---

## End-to-End Hackathon Demo Scenario

1. Log in as **Citizen** (`citizen@civicsense.demo`).
2. Go to **Report New Issue** (`/citizen/report`), select the **Pothole (Hospital Rd)** preset (or upload your own image), and click **Analyse Photo with AI Vision**.
3. Review/edit the AI classification, advance to Step 2 to inspect the GPS pin next to **St. Martha's Hospital**, then advance to Step 3.
4. Observe the live **8-factor Priority Score**, **Duplicate Cluster match** (`CIV-1042` / `CLU-MG-01`), and **Repeat Failure / Warranty Breach alert** (`REP-2025-88`). Submit the report.
5. Sign in as **Municipal Authority** (`authority@civicsense.demo`), open **Command Overview**, **Priority Queue**, **Root-Cause**, and inspect `#CIV-1042`.
6. Assign or inspect the work order under **Apex RoadTech Infra**, then sign in as **Contractor** (`contractor@civicsense.demo`) to view the work order, update progress, and upload an after-repair completion image.
7. Return to **Authority → Repair Verification**, inspect the AI advisory comparison and remaining concerns, and click **Approve & Verify Repair** (human sign-off).
8. Check **Civic Credits** (+50 verified bonus awarded to citizen), **Ward Health**, and ask **AI Copilot**: *"Which other locations in this ward need preventive road maintenance?"*

---

## Environment Variables

### Server (`server/.env`)
| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Optional | Enables live `gemini-2.0-flash` Vision, before/after comparison & Copilot (falls back clearly to deterministic demo mode if unset) |
| `JWT_SECRET` | Yes (prod) | Strong random secret for signing JWT sessions |
| `PORT` | Optional | API port (default `5000`) |
| `CLIENT_ORIGIN` | Yes (prod) | Deployed frontend URL for strict CORS allowlisting |
| `NODE_ENV` | Optional | `development` or `production` |

### Client (`client/.env`)
| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | Optional | Backend `/api` base URL (leave unset locally to use Vite proxy to `http://localhost:5000`) |

---

## Testing & Deployment

```bash
# Run automated intelligence layer tests (8 modules)
npm test

# Build both backend & frontend for production
npm run build
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Render/Railway (backend + persistent SQLite disk) and Vercel/Netlify (frontend + SPA rewrites via `client/vercel.json` and `client/public/_redirects`) instructions, SQLite WAL backup procedures, and security checklist.

---

## Known Limitations / Transparent Fallbacks

- **Gemini AI:** Runs live when `GEMINI_API_KEY` is provided; otherwise uses clearly labeled deterministic/demo fallback responses while still retrieving real SQLite records for AI Copilot.
- **Predictive Failure Engine:** Uses a transparent, rule-based risk heuristic rather than a statistically validated trained ML model.
- **Budgets & Weather Scenarios:** Municipal expenditure figures are simulated demo data; weather supports both live Open-Meteo telemetry and labeled demo scenarios.
- **Password Reset Email:** Generates a demo reset token in the API response instead of sending real SMTP email.
- **Social Signals:** Supports manual entries and sample feeds only (no scraping of private social media accounts).
