# TripCraft AI — Deployment & Operations Guide

## 1. Deployment Topology

```mermaid
flowchart TB
  Users["Users (Desktop & Mobile)"] --> LB["HTTPS Reverse Proxy / Edge"]
  LB --> Web["Web Container (Next.js Standalone :3000)"]
  Web --> Health["GET /api/v1/health"]
  Web --> PG["Managed PostgreSQL (Neon / Supabase / RDS)"]
  Web --> Redis["Managed Redis"]
  Worker["Worker Container (workers/itinerary.worker.js)"] --> Redis
  Worker --> PG
  Worker --> Providers["External Travel & AI APIs"]
```

## 2. Environment Requirements

Copy `.env.example` to `.env` and provide values appropriate for your environment. At production runtime (`NODE_ENV=production`), `src/config/env.js` strictly enforces `DATABASE_URL` and `AUTH_SECRET`.

External provider keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `GEOAPIFY_API_KEY`, `GOOGLE_MAPS_SERVER_API_KEY`, `OPENROUTESERVICE_API_KEY`, `OPENWEATHER_API_KEY`, `ABLY_API_KEY`, `RESEND_API_KEY`, `CLOUDINARY_*`) are optional during local/CI startup — when absent, TripCraft AI degrades gracefully using curated fallbacks while surfacing explicit `ESTIMATED`/`UNAVAILABLE` verification states.

### Vercel and Google sign-in

Apply pending Prisma migrations to the database used by Vercel Production before deploying. Use `npm run db:migrate:status` to check migration history and `npm run db:migrate:deploy` to apply pending migrations. The Vercel production build checks migration status before compiling.

If a release is already serving and `/api/v1/health` returns `database: schema_missing`, apply the pending migrations to that database and check the endpoint again. A healthy database check returns `database: connected`.

The production defaults in `.env.production` use `https://tripcraftwithakash.vercel.app` for `APP_URL`, `NEXT_PUBLIC_APP_URL`, and `AUTH_URL`. Set any overrides in Vercel's Production environment to that same origin and redeploy. For a preview deployment or a self-hosted build, set all three variables to that environment's origin. Local development reads the localhost values in `.env`.

Add `https://tripcraftwithakash.vercel.app/api/auth/callback/google` to the Google OAuth client's authorized redirect URIs. Use `http://localhost:3000/api/auth/callback/google` for local development.

## 3. Running Locally (Web + Worker)

1. Start PostgreSQL & Redis (or point `DATABASE_URL` and `REDIS_URL` to managed services):
   ```bash
   docker compose up -d postgres redis
   ```
2. Install packages, generate Prisma Client, and run additive migrations:
   ```bash
   npm ci
   npm run db:generate
   npm run db:migrate:deploy
   ```
3. Seed sample destinations (optional for fresh DB):
   ```bash
   npm run db:seed
   ```
4. Start both the Next.js server and background itinerary worker:
   ```bash
   npm run dev
   npm run worker
   ```

## 4. Production Docker Stack

Build and boot `postgres`, `redis`, `web` (healthchecked on `/api/v1/health`), and `worker` cleanly:

```bash
docker compose up -d --build
```

Apply database migrations before promoting a new release (`npx prisma migrate deploy`, automated in `.github/workflows/deploy.yml`).
