# TripCraft AI — Database Architecture & Migrations

TripCraft AI uses **PostgreSQL** managed through **Prisma ORM** (`prisma/schema.prisma`) with non-destructive additive migrations in `prisma/migrations/`.

## 1. Entity Relationship Overview

```mermaid
erDiagram
  User ||--o{ Trip : owns
  User ||--o| UserPreference : configures
  User ||--o{ SavedPlace : bookmarks
  Trip ||--o{ TripMember : has
  Trip ||--o{ TripInvitation : issues
  Trip ||--o{ TripDestination : spans
  Trip ||--o| Itinerary : plans
  Trip ||--o{ ItineraryDay : contains
  ItineraryDay ||--o{ Activity : schedules
  Activity }o--o| PlaceReference : grounds
  ItineraryDay ||--o{ RouteSegment : connects
  Trip ||--o{ Accommodation : stays
  Trip ||--o{ TransportSegment : transits
  Trip ||--o| Budget : allocates
  Trip ||--o{ Expense : records
  Expense ||--o{ ExpenseSplit : divides
  Trip ||--o{ Settlement : balances
  Trip ||--o{ Conversation : chats
  Conversation ||--o{ Message : logs
  Trip ||--o{ GenerationJob : queues
  Trip ||--o{ ShareLink : shares
```

## 2. Migration History

1. `00000000000000_init_baseline` — Initial PostgreSQL baseline matching live database tables.
2. `00000000000001_enum_expansion` — Additive enum additions (`TripStatus.ARCHIVED`, `VerificationStatus.UNVERIFIED/STALE`, `GenerationJobStatus`, `TransportLegType`, `ProposalStatus`) separated cleanly to satisfy PostgreSQL enum transaction commitment rules.
3. `00000000000002_production_architecture` — Additive tables (`UserPreference`, `PlaceReference`, `TravelFact`, `SavedPlace`, `TripDestination`, `Itinerary`, `RouteSegment`, `Accommodation`, `TransportSegment`, `ReservationReference`, `Budget`, `Conversation`, `Message`, `GenerationJob`, `ShareLink`) plus `BigInt` minor-unit money columns (`*Minor`), `sessionVersion`, hashed token columns (`tokenHash`), `timezone`, and `localDate` fields.

Backfill script: `scripts/backfill-normalized.mjs` initializes default `UserPreference` rows and synchronizes existing trips' `Budget` records without modifying legacy data.

## 3. Financial Precision Standard

All monetary amounts use deterministic minor-unit integer storage (`BigInt` in PostgreSQL, e.g., `100` paise = `1.00 INR`, normalized cleanly to numbers in repository DTOs via `src/server/repositories/base.js` and penny-remainder split distribution in `src/lib/expense-splitting.js`).

## 4. Operational Commands

- Generate client: `npm run db:generate`
- Apply additive migrations safely: `npm run db:migrate:deploy`
- Inspect migration state: `npx prisma migrate status`
- Backfill normalized rows safely: `node scripts/backfill-normalized.mjs`
