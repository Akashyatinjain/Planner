-- Additive migration for 100-Destination Indian Discovery Catalog
ALTER TABLE "Destination"
  ADD COLUMN IF NOT EXISTS "region" TEXT,
  ADD COLUMN IF NOT EXISTS "catalogTier" TEXT NOT NULL DEFAULT 'INDIA_100',
  ADD COLUMN IF NOT EXISTS "travellerTypes" TEXT[] NOT NULL DEFAULT ARRAY['SOLO', 'COUPLE', 'FAMILY', 'FRIENDS']::TEXT[],
  ADD COLUMN IF NOT EXISTS "culturalExperiences" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "adventureActivities" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "nearbyDestinations" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "suggestedItinerary" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "travelTips" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "nearestAirport" TEXT,
  ADD COLUMN IF NOT EXISTS "nearestRailway" TEXT,
  ADD COLUMN IF NOT EXISTS "permitRequirements" TEXT,
  ADD COLUMN IF NOT EXISTS "isHiddenGem" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "lastVerifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS "Destination_state_idx" ON "Destination"("state");
CREATE INDEX IF NOT EXISTS "Destination_region_idx" ON "Destination"("region");
CREATE INDEX IF NOT EXISTS "Destination_catalogTier_idx" ON "Destination"("catalogTier");
CREATE INDEX IF NOT EXISTS "Destination_isHiddenGem_idx" ON "Destination"("isHiddenGem");
