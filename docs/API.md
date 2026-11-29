# TripCraft AI — API v1 Reference

Canonical RESTful endpoints live under `/api/v1/` and return a standard JSON envelope:

```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": {
    "requestId": "uuid",
    "timestamp": "2026-11-29T00:00:00.000Z"
  }
}
```

Error responses return `"success": false`, `"data": null`, and `"error": { "code", "message", "details?" }`.

## Request Conventions

- **Authentication**: Auth.js HTTP-only session cookie verified against PostgreSQL `User.sessionVersion`.
- **CSRF**: State-changing endpoints enforce `verifyOriginCsrf` on cookie-based requests.
- **Idempotency**: Supported via `Idempotency-Key` header on `POST /api/v1/trips` and `POST /api/v1/trips/[tripId]/itinerary/generate`.
- **Optimistic Locking**: Supports `expectedVersion` on trip/budget/note/activity updates (`409 CONFLICT` on drift).

## Endpoint Catalog

| Domain | Method & Path | Access | Summary |
| :--- | :--- | :--- | :--- |
| Health | `GET /api/v1/health` | Public | Postgres, Redis & provider capability status |
| Auth | `POST /api/v1/auth/register` | Public (RL) | Create account & send verification token |
| Auth | `POST /api/v1/auth/verify-email` | Public (RL) | Verify SHA-256 hashed email token |
| Auth | `POST /api/v1/auth/forgot-password` | Public (RL) | Issue SHA-256 reset token (uniform response) |
| Auth | `POST /api/v1/auth/reset-password` | Public (RL) | Reset password & increment `sessionVersion` |
| Profile | `GET / PATCH / DELETE /api/v1/users/me` | Auth | Read, update prefs, or anonymize/delete account |
| Profile | `POST /api/v1/users/me/change-password` | Auth | Update password & rotate `sessionVersion` |
| Profile | `GET /api/v1/users/me/export` | Auth | BigInt-safe GDPR personal data export |
| Saved | `GET / POST / DELETE /api/v1/users/me/saved` | Auth | Manage saved destinations/places (`SavedPlace`) |
| Trips | `GET / POST /api/v1/trips` | Auth | List trips or create draft/trip |
| Trips | `GET / PATCH / DELETE /api/v1/trips/[tripId]` | Viewer/Editor/Owner | Read, update (`PATCH`), or delete trip |
| Trips | `POST /api/v1/trips/[tripId]/duplicate` | Viewer | Clone trip into new personal copy |
| Trips | `POST /api/v1/trips/[tripId]/archive` | Owner | Archive or unarchive trip |
| Planner | `GET /api/v1/trips/[tripId]/itinerary` | Viewer | Fetch itinerary days, stops, stays, transport & versions |
| Planner | `POST /api/v1/trips/[tripId]/itinerary/generate` | Editor | Enqueue 9-phase generation (`202 Accepted` + `jobId`) |
| Planner | `POST /api/v1/trips/[tripId]/itinerary/validate` | Viewer | Run hard & soft itinerary constraint validator |
| Planner | `POST /api/v1/trips/[tripId]/itinerary/optimize` | Editor | Run mode-aware 2-opt route optimization |
| Planner | `GET /api/v1/trips/[tripId]/itinerary/versions` | Viewer | List saved itinerary snapshots |
| Planner | `POST /api/v1/trips/[tripId]/itinerary/restore` | Editor | Restore a saved snapshot cleanly |
| Planner | `POST /api/v1/trips/[tripId]/days/[dayId]/regenerate` | Editor | Queue locked-pin-preserving single-day regeneration |
| Activities | `GET / POST /api/v1/trips/[tripId]/activities` | Viewer/Editor | List or add scheduled activities |
| Activities | `PATCH / DELETE /api/v1/trips/[tripId]/activities/[activityId]` | Editor | Edit, lock/unlock, or delete activity |
| Activities | `POST /api/v1/trips/[tripId]/activities/reorder` | Editor | Reorder day stops atomically |
| Jobs | `GET /api/v1/generation-jobs/[jobId]` | Auth (Owner) | Poll async queue progress (`0-100%`) |
| Jobs | `POST /api/v1/generation-jobs/[jobId]/cancel` | Auth (Owner) | Cooperative cancellation of running job |
| Jobs | `POST /api/v1/generation-jobs/[jobId]/retry` | Auth (Owner) | Retry failed/cancelled generation job |
| Stays & Transit | `GET / POST / DELETE /api/v1/trips/[tripId]/stays` | Viewer/Editor | Manage accommodations |
| Stays & Transit | `GET / POST / DELETE /api/v1/trips/[tripId]/transport` | Viewer/Editor | Manage transport segments |
| External Data | `GET /api/v1/destinations/search` | Public | Autocomplete cities (Geoapify / Google / Catalog) |
| External Data | `GET /api/v1/places/search` | Auth | Search nearby POIs (`PlaceReference`) |
| External Data | `GET /api/v1/places/[placeId]` | Auth | Retrieve place details by `PlaceReference.id` |
| External Data | `POST /api/v1/routes/calculate` | Auth | Point-to-point distance, duration & polyline |
| External Data | `POST /api/v1/routes/matrix` | Auth | Multi-stop distance & time matrix |
| External Data | `GET /api/v1/weather` | Auth | Horizon-guarded forecast (`VERIFIED` / `UNAVAILABLE`) |
| External Data | `GET /api/v1/hotels/search` | Auth | Accommodation suggestions / curated price bands |
| External Data | `GET /api/v1/transport/search` | Auth | Transit corridors & India regional advisories |
| Finance | `GET / PATCH /api/v1/trips/[tripId]/budget` | Viewer/Editor | Minor-unit budget allocation & actuals sync |
| Finance | `GET / POST /api/v1/trips/[tripId]/expenses` | Viewer/Editor | List/add shared expenses (`EQUAL`, `EXACT`, `PERCENT`) |
| Finance | `PATCH / DELETE /api/v1/trips/[tripId]/expenses/[expenseId]` | Editor | Update or remove expense cleanly |
| Finance | `GET / POST /api/v1/trips/[tripId]/settlements` | Viewer/Member | View debt minimization plan & record settlement |
| Finance | `PATCH / DELETE /api/v1/trips/[tripId]/settlements/[settlementId]` | Member | Confirm or revert settlement |
| Collaborate | `GET /api/v1/trips/[tripId]/members` | Viewer | List members & active invitations |
| Collaborate | `PATCH / DELETE /api/v1/trips/[tripId]/members/[memberId]` | Owner | Change role / transfer ownership / remove member |
| Collaborate | `POST / DELETE /api/v1/trips/[tripId]/invitations` | Owner | Issue email/link invite (hashed token) or revoke |
| Collaborate | `DELETE /api/v1/trips/[tripId]/invitations/[invitationId]` | Owner | Revoke specific invitation |
| Collaborate | `POST /api/v1/invitations/[token]/accept` | Auth | Accept or decline invitation cleanly |
| Collaborate | `GET / POST / DELETE /api/v1/trips/[tripId]/comments` | Viewer/Author | Threaded discussion comments |
| Collaborate | `POST /api/v1/trips/[tripId]/votes` | Viewer | Vote up/down on activities or days |
| Collaborate | `GET / POST / PATCH / DELETE /api/v1/trips/[tripId]/notes` | Viewer/Editor | Optimistic shared trip notes |
| Collaborate | `GET / POST / PATCH / DELETE /api/v1/trips/[tripId]/packing` | Viewer/Editor | Shared packing checklist |
| Assistant | `POST /api/v1/assistant/chat` | Auth | Run tool-grounded assistant turn & propose diff |
| Assistant | `GET /api/v1/assistant/conversations` | Auth | List assistant conversation threads |
| Assistant | `GET / DELETE /api/v1/assistant/conversations/[id]` | Auth | Fetch or delete conversation |
| Assistant | `POST /api/v1/assistant/proposals/[id]/apply` | Editor | Confirm or dismiss version-checked proposal |
| Notifications | `GET /api/v1/notifications` | Auth | List user notifications & unread count |
| Notifications | `PATCH /api/v1/notifications/[id]` | Auth | Mark notification read |
| Notifications | `POST /api/v1/notifications/read-all` | Auth | Mark all notifications read |
| Share & Export | `GET / POST / DELETE /api/v1/trips/[tripId]/share` | Viewer/Editor | Create, rotate or revoke `ShareLink` |
| Share & Export | `GET /api/v1/trips/[tripId]/export` | Viewer | Export itinerary as `json`, `csv` (safe), or `ics` |
| Admin | `GET /api/v1/admin/analytics` | Admin | Anonymized platform usage, jobs & telemetry |

OpenAPI 3.1 machine-readable schema: [openapi.json](./openapi.json).
