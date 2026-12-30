# SprintIQ — Role-Based AI Sprint Planning & Project Management Platform

An enterprise SaaS project management platform built with **React + Vite + Tailwind CSS + Recharts** on the frontend and **Node.js + Express + SQLite (`node:sqlite`) + WebSockets (`ws`)** on the backend, with pluggable LLM integration (Ollama, OpenAI-compatible, or Gemini) and a deterministic NLP fallback engine.

## Features

- **Role-Based Authentication & Strict RBAC**: Single login form (Email or Employee ID + Password, bcrypt hashing, JWT verified against live DB user records — client-supplied roles are never trusted). Three roles: **Company Head** (read-only executive monitoring), **Team Leader** (scoped to assigned teams & projects), and **Employee** (scoped to assigned tasks).
- **Company Head Dashboard**: Organization KPIs, team-wise performance comparison chart, project status donut, employee productivity overview, live activity stream, and read-only project deep-dive (sprints, timeline, delays, employee progress, AI analysis).
- **Team Leader Dashboard**: Assigned team members with skills/experience/workload/capacity bars, active sprints, delayed/blocked tasks, employee performance table, skill & capacity editor, and AI Project Creation wizard.
- **AI-Powered Project Creation**: Accepts project metadata + abstract text + PDF/TXT file upload. Extracts objectives, functional/technical requirements, major modules, dependencies, development phases, and potential risks, then generates a fully **editable** sprint plan fitted to project dates.
- **Intelligent Workload-Aware Task Allocation**: Deterministic scoring across skill match (45), experience fit (20), capacity headroom (15), fairness/load balance (12), and deadline conflicts (8). Strictly enforces max capacity limits (never over-allocates), validates acyclic dependencies, explains every selection and rejected alternative, and supports manual overrides with backend re-validation before approval.
- **Employee Workspace & Real-Time Sync**: Shows active projects, current sprint, assigned tasks, daily progress update submission form, and an **immutable** daily progress history log. Every update recalculates task, sprint, and project completion transactionally and pushes live WebSocket updates to all connected dashboards.

## Project Structure

```
sprint_own/
├── .env.example        # Server & LLM configuration template
├── package.json        # Root scripts (dev, build, start, seed, test:e2e)
├── server/             # Express API, SQLite schema, AI service, Allocation engine, WebSockets
│   ├── src/
│   │   ├── db/         # connection.js, schema.js (14 tables), seed.js
│   │   ├── middleware/ # auth.js (JWT + fresh DB role lookup), validate.js
│   │   ├── services/   # aiService.js, abstractParser.js, allocationEngine.js, progressService.js, wsHub.js
│   │   └── routes/     # auth, company, teams, projects, tasks, progress, ai
│   └── tests/e2e.js    # Automated end-to-end API & RBAC test suite
└── client/             # React 18 + Vite + Tailwind CSS + Recharts SPA
    └── src/
        ├── api/        # Fetch client wrapper
        ├── context/    # AuthContext, SyncContext (WebSocket auto-reconnect + toasts)
        ├── components/ # Layout, ui primitives, charts, ProjectDetailView
        └── pages/      # Login, CompanyHead, TeamLeader, TeamMembers, CreateProjectWizard, Employee
```

## Quick Start

1. **Initialize the database** (creates SQLite schema & initial accounts):
   ```powershell
   npm.cmd run seed
   ```
   *(To wipe and re-seed from scratch: `node server/src/db/seed.js --reset`)*

2. **Run in development** (API on `http://localhost:4000`, Vite UI on `http://localhost:5173`):
   ```powershell
   npm.cmd run dev
   ```

3. **Build for production**:
   ```powershell
   npm.cmd run build
   npm.cmd start
   ```

4. **Configure an External LLM (optional)**:
   Copy `.env.example` to `.env` and configure `LLM_PROVIDER` (`ollama`, `openai`, `gemini`, `auto`, or `local`). When no external LLM server or API key is configured, SprintIQ uses its built-in deterministic NLP abstract analyzer and clearly indicates the engine in the UI.

## Initialized Accounts (from `npm run seed`)

Password for all initialized accounts: `Password@123`

| Role | Email | Employee ID | Scope |
|------|-------|-------------|-------|
| Company Head | `head@sprintiq.com` | `EMP-001` | Read-only org visibility |
| Team Leader | `leader.platform@sprintiq.com` | `EMP-101` | Platform Engineering |
| Team Leader | `leader.ai@sprintiq.com` | `EMP-102` | Data & AI Labs |
| Employee | `alex.rivera@sprintiq.com` | `EMP-201` | Senior Backend Engineer |
| Employee | `sophia.patel@sprintiq.com` | `EMP-202` | Senior Frontend Engineer |
| Employee | `liam.oconnor@sprintiq.com` | `EMP-301` | Lead ML Engineer |
| Employee | `ananya.sharma@sprintiq.com` | `EMP-302` | Senior Python Engineer |

## Keeping Render & Neon Awake (Production)

On free plans, **Render** spins down inactive web services after **15 minutes**, and **Neon** suspends idle Postgres computes after **5 minutes** (with a **100 CU-hours/month** Free allowance, equal to ~400 hours/month at `0.25 CU`).

SprintIQ includes two complementary layers to prevent cold-start errors:

1. **Endpoints & In-Process DB Keep-Alive (`server/src/index.js`, `render.yaml`)**
   - `GET /api/live`: Fast `200 OK` liveness check that keeps the Render web server awake without querying PostgreSQL.
   - `GET /api/health`: Full health check that warms/queries Neon PostgreSQL.
   - `DB_KEEP_ALIVE_ENABLED=true` in `render.yaml` pings PostgreSQL (`SELECT 1`) every `240000` ms (4 minutes) during `DB_KEEP_ALIVE_HOURS` (default `08:00-20:00` `Asia/Kolkata`, ~93 CU-hours/month — safely below Neon's 100 CU-hour Free cap). Set `DB_KEEP_ALIVE_HOURS=00:00-24:00` for 24/7 DB keep-alive (requires a paid Neon Launch/Scale plan or staying within monthly quota).

2. **Automated External Keep-Alive Pings (choose GitHub Actions, an external monitor, or both)**
   - **GitHub Actions (`.github/workflows/keep-awake.yml`)**: Runs every 5 minutes.
     - In your GitHub repository go to **Settings → Secrets and variables → Actions → Variables** and add:
       - `RENDER_API_URL` = `https://<your-render-service>.onrender.com`
       - Optional: `KEEP_DB_AWAKE_MODE` = `active-hours` (default), `always` (24/7 `/api/health`), or `off` (`/api/live` only)
       - Optional: `KEEP_DB_AWAKE_UTC_HOURS` = `02:30-14:30` (matches `08:00-20:00` IST)
   - **External Uptime Monitor (recommended alongside GitHub Actions, since GitHub cron can jitter or pause after 60 days without commits)**:
     - **cron-job.org** (free, supports 4–5 min intervals) or **UptimeRobot** (free, 5-min intervals):
       - Monitor URL for Render 24/7: `https://<your-render-service>.onrender.com/api/live` every **5–10 minutes** (keeps Render awake 24/7, while `DB_KEEP_ALIVE_ENABLED=true` inside Render keeps Neon warm during `DB_KEEP_ALIVE_HOURS`).
       - If you want external pings alone to keep both Render & Neon warm 24/7 without active-hour limits, ping `https://<your-render-service>.onrender.com/api/health` every **4 minutes** on cron-job.org (note Neon Free's 100 CU-hr/mo cap).

3. **Zero-Cold-Start Alternative (Paid Plans)**:
   - Upgrade Render in `render.yaml` from `plan: free` to `plan: starter`, and upgrade Neon to Launch/Scale and disable scale-to-zero (`suspend_timeout_seconds: -1`).
