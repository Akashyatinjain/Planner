# TripCraft AI — Security Architecture & Controls

## 1. Threat Mitigations & Boundaries

```mermaid
flowchart LR
  Request["Incoming Request"] --> Edge["CSP, HSTS & Security Headers (next.config.mjs)"]
  Edge --> AuthMW["Auth.js Route Guard (auth.config.js)"]
  AuthMW --> CSRF["Same-Origin / CSRF Check (verifyOriginCsrf)"]
  CSRF --> SessionVer["Active User & sessionVersion Verification"]
  SessionVer --> RBAC["Resource RBAC: Owner / Editor / Viewer (authorization.js)"]
  RBAC --> RateLimit["Redis Atomic Lua Rate Limiter (rate-limit.js)"]
  RateLimit --> Service["Zod Validation + SSRF Guard + Parameterized Prisma"]
```

## 2. Implemented Controls

- **Authentication & Instant Session Revocation**:
  - Passwords hashed with `bcryptjs` (cost 12).
  - JWT callbacks track `sessionVersion`; changing/resetting a password or deleting an account increments `sessionVersion` (checked against DB on every session read in `src/lib/auth.js`).
  - Email verification and password reset tokens are 32-byte random values stored strictly as **SHA-256 hashes** (`tokenHash`, `src/server/security/tokens.js`).
  - Account registration and password reset endpoints return uniform generic messaging to mitigate user enumeration.
- **Strict Private-Trip Isolation (Privacy by Design)**:
  - `requireTripAccess(tripId, requiredRole)` grants trip access **only** to the trip `ownerId` or explicit `TripMember` rows. Global `ADMIN` accounts receive NO implicit access to private user trips.
  - `/admin/trips` and `/admin` overview consume `adminRepository.listAnonymizedTrips`, exposing anonymized country/duration/budget telemetry only.
- **CSRF, SSRF & XSS Protections**:
  - `verifyOriginCsrf` checks `Origin` / `Referer` against `Host` on cookie-authenticated mutations.
  - `assertSafeExternalUrl` (`src/server/security/url-validator.js`) blocks `javascript:`, `data:`, non-HTTPS schemes, `localhost`, `.internal`/`.local`, and private RFC1918 / IPv6 ULA / cloud metadata (`169.254.169.254`) targets for user-supplied receipt/booking URLs.
  - Interactive MapLibre popups (`src/components/maps/trip-map.jsx`) escape HTML characters explicitly before DOM injection.
  - CSV exports (`src/server/services/share-export.service.js`) neutralize leading formula characters (`=`, `+`, `-`, `@`, tab, CR).
  - HTTP response headers set `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and production `Strict-Transport-Security`.
- **Distributed Rate Limiting & Redacted Logging**:
  - `src/lib/rate-limit.js` uses an atomic Redis Lua `INCR` + `PEXPIRE` script with a bounded LRU in-memory fallback and `TRUST_PROXY` header guard.
  - `src/server/monitoring/logger.js` emits structured JSON logs with recursive redaction (`password`, `token`, `secret`, `authorization`, `apiKey`, `cookie`).
- **AI Assistant Guardrails**:
  - Assistant operates exclusively via server-verified tools (`src/lib/ai/assistant-tools.js`), cannot invoke direct DB writes directly from model output, strips proposals for `VIEWER` role, and enforces optimistic `expectedTripVersion` checks (`409 Conflict`) on proposal confirmation.
