# TripCraft AI — Architecture Guide

**Tagline:** Dream. Plan. Explore.

TripCraft AI is organized as a **modular monolith** built on Next.js App Router (JavaScript ES6+ / JSX), Prisma + PostgreSQL, Redis + BullMQ, and pluggable external travel & AI providers.

## 1. Layered Request Lifecycle

All `/api/v1` endpoints follow a strict server pipeline:

`Client -> Route Handler -> Auth & Session Version -> Trip RBAC -> Zod Schema Validation -> Service Layer -> Repository Layer -> PostgreSQL -> Response Envelope`

- **Route Handlers (`src/app/api/v1/**`)**: Thin HTTP boundary (`resolveRequestId`, `verifyOriginCsrf`, `requireAuth`/`requireTripAccess`, Zod schema parsing via service, canonical `{ success, data, error, meta }` response via `src/lib/response.js`).
- **Services (`src/server/services/**`)**: Encapsulate domain workflows (`auth.service.js`, `user.service.js`, `trip.service.js`, `finance.service.js`, `collaboration.service.js`, `assistant.service.js`, `share-export.service.js`), audit logging, and real-time notifications.
- **Repositories (`src/server/repositories/**`)**: Encapsulate Prisma data access, `BigInt` minor-unit normalization (`minorToMajor`, `majorToMinor`), and optimistic concurrency updates.
- **External Integrations (`src/server/integrations/**`)**: Provider interface + adapter abstraction wrapped with single-flight Redis/memory caching (`withSingleflightCache`), circuit breaker (`withCircuitBreaker`), bounded fetch timeouts (`fetchExternalJson`), and `ApiUsageLog` telemetry.

## 2. System Component Diagram

```mermaid
flowchart TB
  Browser["Web Browser & Mobile PWA"] --> NextApp["Next.js App Router (RSC + API v1)"]
  NextApp --> Auth["Auth.js v5 (JWT + SessionVersion)"]
  NextApp --> Services["Domain Services Layer"]
  Services --> Repos["Prisma Repository Layer"]
  Repos --> Postgres["PostgreSQL (Primary Data Store)"]
  Services --> Redis["Redis (Rate Limit, Cache, Queues)"]
  Services --> Integrations["External Provider Adapters"]
  Integrations --> Places["Geoapify / Google Places"]
  Integrations --> Routes["OpenRouteService / Google Routes"]
  Integrations --> Weather["OpenWeather Forecast"]
  Integrations --> LLM["Gemini / OpenAI Structured AI"]
  NextApp --> Queue["BullMQ Queue (itinerary-generation)"]
  Queue --> Worker["Standalone Node Worker (workers/itinerary.worker.js)"]
  Worker --> Planner["9-Phase Hybrid Planner Engine"]
  Planner --> Repos
```

## 3. 9-Phase Hybrid Itinerary Generation Pipeline

Every generated or day-regenerated itinerary goes through deterministic grounding and constraint repair (`src/server/planner/orchestrator.js`):

```mermaid
flowchart LR
  Prefs["Trip Preferences"] --> Fetch["1. Destination & Place Verification (place-verifier.js)"]
  Fetch --> Cluster["2. Dedupe, Avoid/Dietary Filter & Spatial Clustering (candidate-selector.js)"]
  Cluster --> Personalize["3. Controlled AI Ranking & Explanations (personalizer.js)"]
  Personalize --> Optimize["4. Mode-Aware Route Matrix & 2-Opt (route-optimizer.js)"]
  Optimize --> Schedule["5. IANA Timezone & Opening-Hours Timeline (time-scheduler.js)"]
  Schedule --> Budget["6. Integer Minor-Unit Budget Engine (budget-calculator.js)"]
  Budget --> Solve["7. Hard Validator & Bounded Repair (constraint-solver.js)"]
  Solve --> Commit["8. Transactional Snapshot + itinerary_versions (Postgres)"]
```

- **Strict Grounding Contract**: AI personalization selects only from verified `candidateId` entries supplied server-side and is verified again in `itinerary-validator.js` before commit.
- **Honest Verification Statuses**: Records carry explicit status badges (`VERIFIED`, `ESTIMATED`, `UNVERIFIED`, `STALE`, `UNAVAILABLE`) across places, distances, and weather.

## 4. Real-Time & Async Execution

- **Itinerary Generation Jobs (`GenerationJob`)**: `POST /api/v1/trips/[tripId]/itinerary/generate` creates a `GenerationJob` row (`QUEUED`), returns `202 Accepted` with `jobId`, and enqueues to BullMQ (`workers/itinerary.worker.js`). When Redis is unavailable in local development and `INLINE_JOB_FALLBACK` is enabled, it executes safely in-process.
- **UI Polling & Cancel**: Frontend polls `GET /api/v1/generation-jobs/[jobId]` with progress bar stages (`QUEUED -> FETCHING_DATA -> VERIFYING_PLACES -> GENERATING -> OPTIMIZING_ROUTES -> CALCULATING_BUDGET -> VALIDATING -> SAVING -> COMPLETED`) and supports cooperative `POST /cancel` and `POST /retry`.
- **Realtime Sync (`src/lib/realtime.js`)**: Uses Ably Channels when configured for live itinerary/expense/collaboration updates.
