-- AlterTable
ALTER TABLE "Activity" ADD COLUMN     "endMinute" INTEGER,
ADD COLUMN     "estimatedCostMinor" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "localDate" TEXT,
ADD COLUMN     "openingHoursStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN     "placeReferenceId" TEXT,
ADD COLUMN     "startMinute" INTEGER;

-- AlterTable
ALTER TABLE "BudgetCategory" ADD COLUMN     "allocatedMinor" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "budgetId" TEXT;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "amountMinor" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "convertedAmountMinor" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ExpenseSplit" ADD COLUMN     "owedAmountMinor" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ItineraryDay" ADD COLUMN     "itineraryId" TEXT,
ADD COLUMN     "localDate" TEXT,
ADD COLUMN     "timezone" TEXT,
ADD COLUMN     "versionId" TEXT;

-- AlterTable
ALTER TABLE "ItineraryVersion" ADD COLUMN     "itineraryId" TEXT;

-- AlterTable
ALTER TABLE "Settlement" ADD COLUMN     "settledAmountMinor" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "allocationPrefs" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "estimatedTotalMinor" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "localEndDate" TEXT,
ADD COLUMN     "localStartDate" TEXT,
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
ADD COLUMN     "totalBudgetMinor" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "TripInvitation" ADD COLUMN     "tokenHash" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "UserPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "preferredCurrency" TEXT NOT NULL DEFAULT 'INR',
    "preferredLanguage" TEXT NOT NULL DEFAULT 'en',
    "homeCity" TEXT,
    "defaultBudgetMinor" BIGINT,
    "travelInterests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredTransport" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "dietaryPreferences" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "accommodationPrefs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notificationPrefs" JSONB NOT NULL DEFAULT '{"emailInvitations":true,"emailItineraryUpdates":true,"emailBudgetWarnings":true,"inAppAll":true}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaceReference" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "canonicalName" TEXT NOT NULL,
    "formattedAddress" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "timezone" TEXT,
    "category" TEXT,
    "openingHoursJson" JSONB,
    "weeklyClosedDays" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rating" DOUBLE PRECISION,
    "reviewCount" INTEGER,
    "estimatedDurationMin" INTEGER,
    "accessibilitySummary" TEXT,
    "sourceUrl" TEXT,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaceReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TravelFact" (
    "id" TEXT NOT NULL,
    "placeReferenceId" TEXT,
    "tripId" TEXT,
    "destinationSlug" TEXT,
    "factType" TEXT NOT NULL,
    "valueJson" JSONB NOT NULL,
    "numericValue" DECIMAL(14,4),
    "currency" TEXT,
    "sourceProvider" TEXT NOT NULL,
    "externalId" TEXT,
    "sourceUrl" TEXT,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TravelFact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedPlace" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "destinationId" TEXT,
    "placeReferenceId" TEXT,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedPlace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripDestination" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "placeReferenceId" TEXT,
    "name" TEXT NOT NULL,
    "city" TEXT,
    "country" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "timezone" TEXT,
    "arrivalDate" TIMESTAMP(3),
    "departureDate" TIMESTAMP(3),
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripDestination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Itinerary" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "activeVersionId" TEXT,
    "generationStatus" "VerificationStatus" NOT NULL DEFAULT 'ESTIMATED',
    "summary" TEXT,
    "warnings" JSONB NOT NULL DEFAULT '[]',
    "assumptions" JSONB NOT NULL DEFAULT '[]',
    "qualityMetrics" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Itinerary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RouteSegment" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "fromActivityId" TEXT,
    "toActivityId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "mode" TEXT NOT NULL DEFAULT 'DRIVING',
    "distanceMeters" INTEGER NOT NULL DEFAULT 0,
    "durationSeconds" INTEGER NOT NULL DEFAULT 0,
    "bufferSeconds" INTEGER NOT NULL DEFAULT 0,
    "polylineGeoJson" JSONB,
    "sourceProvider" TEXT NOT NULL DEFAULT 'ESTIMATE',
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'ESTIMATED',
    "isApproximate" BOOLEAN NOT NULL DEFAULT true,
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RouteSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Accommodation" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "placeReferenceId" TEXT,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "checkInDate" TIMESTAMP(3) NOT NULL,
    "checkOutDate" TIMESTAMP(3) NOT NULL,
    "nights" INTEGER NOT NULL DEFAULT 1,
    "roomsRequired" INTEGER NOT NULL DEFAULT 1,
    "nightlyRateMinor" BIGINT NOT NULL DEFAULT 0,
    "totalCostMinor" BIGINT NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "roomType" TEXT,
    "sourceProvider" TEXT NOT NULL DEFAULT 'MANUAL',
    "externalId" TEXT,
    "bookingUrl" TEXT,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "isConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Accommodation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportSegment" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "legType" "TransportLegType" NOT NULL DEFAULT 'LOCAL',
    "mode" TEXT NOT NULL DEFAULT 'TRAIN',
    "carrierName" TEXT,
    "serviceNumber" TEXT,
    "originName" TEXT NOT NULL,
    "originCode" TEXT,
    "destinationName" TEXT NOT NULL,
    "destinationCode" TEXT,
    "departAtUtc" TIMESTAMP(3),
    "arriveAtUtc" TIMESTAMP(3),
    "timezone" TEXT,
    "isOvernight" BOOLEAN NOT NULL DEFAULT false,
    "estimatedFareMinor" BIGINT NOT NULL DEFAULT 0,
    "isPerPerson" BOOLEAN NOT NULL DEFAULT true,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "sourceProvider" TEXT NOT NULL DEFAULT 'ESTIMATE',
    "externalId" TEXT,
    "bookingUrl" TEXT,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "isConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransportSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReservationReference" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "title" TEXT NOT NULL,
    "provider" TEXT,
    "confirmationCode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'RECORDED',
    "referenceUrl" TEXT,
    "detailsJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReservationReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Budget" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "plannedMinor" BIGINT NOT NULL DEFAULT 0,
    "estimatedMinor" BIGINT NOT NULL DEFAULT 0,
    "actualMinor" BIGINT NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "isPerPerson" BOOLEAN NOT NULL DEFAULT false,
    "emergencyReservePct" INTEGER NOT NULL DEFAULT 10,
    "includesTransport" BOOLEAN NOT NULL DEFAULT false,
    "includesAccommodation" BOOLEAN NOT NULL DEFAULT true,
    "hasUnknownCosts" BOOLEAN NOT NULL DEFAULT false,
    "allocationPrefs" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tripId" TEXT,
    "title" TEXT NOT NULL DEFAULT 'Travel Assistant Chat',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "role" "ChatRole" NOT NULL,
    "content" TEXT NOT NULL,
    "toolCalls" JSONB,
    "proposalJson" JSONB,
    "proposalStatus" "ProposalStatus",
    "expectedTripVersion" INTEGER,
    "appliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GenerationJob" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "bullJobId" TEXT,
    "idempotencyKey" TEXT,
    "status" "GenerationJobStatus" NOT NULL DEFAULT 'QUEUED',
    "progressPct" INTEGER NOT NULL DEFAULT 0,
    "currentStage" TEXT NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "metricsJson" JSONB,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GenerationJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareLink" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "tokenPrefix" TEXT NOT NULL,
    "label" TEXT,
    "expiresAt" TIMESTAMP(3),
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "lastViewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShareLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserPreference_userId_key" ON "UserPreference"("userId");

-- CreateIndex
CREATE INDEX "PlaceReference_canonicalName_idx" ON "PlaceReference"("canonicalName");

-- CreateIndex
CREATE INDEX "PlaceReference_city_country_idx" ON "PlaceReference"("city", "country");

-- CreateIndex
CREATE INDEX "PlaceReference_expiresAt_idx" ON "PlaceReference"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlaceReference_provider_externalId_key" ON "PlaceReference"("provider", "externalId");

-- CreateIndex
CREATE INDEX "TravelFact_placeReferenceId_factType_idx" ON "TravelFact"("placeReferenceId", "factType");

-- CreateIndex
CREATE INDEX "TravelFact_tripId_idx" ON "TravelFact"("tripId");

-- CreateIndex
CREATE INDEX "TravelFact_expiresAt_idx" ON "TravelFact"("expiresAt");

-- CreateIndex
CREATE INDEX "SavedPlace_userId_idx" ON "SavedPlace"("userId");

-- CreateIndex
CREATE INDEX "SavedPlace_destinationId_idx" ON "SavedPlace"("destinationId");

-- CreateIndex
CREATE INDEX "SavedPlace_placeReferenceId_idx" ON "SavedPlace"("placeReferenceId");

-- CreateIndex
CREATE INDEX "TripDestination_tripId_orderIndex_idx" ON "TripDestination"("tripId", "orderIndex");

-- CreateIndex
CREATE UNIQUE INDEX "Itinerary_tripId_key" ON "Itinerary"("tripId");

-- CreateIndex
CREATE INDEX "Itinerary_tripId_idx" ON "Itinerary"("tripId");

-- CreateIndex
CREATE INDEX "RouteSegment_tripId_idx" ON "RouteSegment"("tripId");

-- CreateIndex
CREATE INDEX "RouteSegment_dayId_sortOrder_idx" ON "RouteSegment"("dayId", "sortOrder");

-- CreateIndex
CREATE INDEX "Accommodation_tripId_idx" ON "Accommodation"("tripId");

-- CreateIndex
CREATE INDEX "Accommodation_placeReferenceId_idx" ON "Accommodation"("placeReferenceId");

-- CreateIndex
CREATE INDEX "TransportSegment_tripId_legType_idx" ON "TransportSegment"("tripId", "legType");

-- CreateIndex
CREATE INDEX "ReservationReference_tripId_idx" ON "ReservationReference"("tripId");

-- CreateIndex
CREATE UNIQUE INDEX "Budget_tripId_key" ON "Budget"("tripId");

-- CreateIndex
CREATE INDEX "Conversation_userId_tripId_idx" ON "Conversation"("userId", "tripId");

-- CreateIndex
CREATE INDEX "Conversation_updatedAt_idx" ON "Conversation"("updatedAt");

-- CreateIndex
CREATE INDEX "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "GenerationJob_idempotencyKey_key" ON "GenerationJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "GenerationJob_tripId_status_idx" ON "GenerationJob"("tripId", "status");

-- CreateIndex
CREATE INDEX "GenerationJob_requestedById_idx" ON "GenerationJob"("requestedById");

-- CreateIndex
CREATE INDEX "GenerationJob_createdAt_idx" ON "GenerationJob"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ShareLink_tokenHash_key" ON "ShareLink"("tokenHash");

-- CreateIndex
CREATE INDEX "ShareLink_tripId_idx" ON "ShareLink"("tripId");

-- CreateIndex
CREATE INDEX "ShareLink_tokenHash_idx" ON "ShareLink"("tokenHash");

-- CreateIndex
CREATE INDEX "Activity_placeReferenceId_idx" ON "Activity"("placeReferenceId");

-- CreateIndex
CREATE INDEX "BudgetCategory_budgetId_idx" ON "BudgetCategory"("budgetId");

-- CreateIndex
CREATE INDEX "ItineraryDay_itineraryId_idx" ON "ItineraryDay"("itineraryId");

-- CreateIndex
CREATE INDEX "Trip_createdAt_idx" ON "Trip"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TripInvitation_tokenHash_key" ON "TripInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "TripInvitation_tokenHash_idx" ON "TripInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");

-- AddForeignKey
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TravelFact" ADD CONSTRAINT "TravelFact_placeReferenceId_fkey" FOREIGN KEY ("placeReferenceId") REFERENCES "PlaceReference"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TravelFact" ADD CONSTRAINT "TravelFact_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedPlace" ADD CONSTRAINT "SavedPlace_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedPlace" ADD CONSTRAINT "SavedPlace_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "Destination"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedPlace" ADD CONSTRAINT "SavedPlace_placeReferenceId_fkey" FOREIGN KEY ("placeReferenceId") REFERENCES "PlaceReference"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripDestination" ADD CONSTRAINT "TripDestination_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripDestination" ADD CONSTRAINT "TripDestination_placeReferenceId_fkey" FOREIGN KEY ("placeReferenceId") REFERENCES "PlaceReference"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Itinerary" ADD CONSTRAINT "Itinerary_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItineraryDay" ADD CONSTRAINT "ItineraryDay_itineraryId_fkey" FOREIGN KEY ("itineraryId") REFERENCES "Itinerary"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItineraryDay" ADD CONSTRAINT "ItineraryDay_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ItineraryVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_placeReferenceId_fkey" FOREIGN KEY ("placeReferenceId") REFERENCES "PlaceReference"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteSegment" ADD CONSTRAINT "RouteSegment_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteSegment" ADD CONSTRAINT "RouteSegment_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "ItineraryDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteSegment" ADD CONSTRAINT "RouteSegment_fromActivityId_fkey" FOREIGN KEY ("fromActivityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteSegment" ADD CONSTRAINT "RouteSegment_toActivityId_fkey" FOREIGN KEY ("toActivityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Accommodation" ADD CONSTRAINT "Accommodation_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Accommodation" ADD CONSTRAINT "Accommodation_placeReferenceId_fkey" FOREIGN KEY ("placeReferenceId") REFERENCES "PlaceReference"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportSegment" ADD CONSTRAINT "TransportSegment_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReservationReference" ADD CONSTRAINT "ReservationReference_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItineraryVersion" ADD CONSTRAINT "ItineraryVersion_itineraryId_fkey" FOREIGN KEY ("itineraryId") REFERENCES "Itinerary"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetCategory" ADD CONSTRAINT "BudgetCategory_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "Budget"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GenerationJob" ADD CONSTRAINT "GenerationJob_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GenerationJob" ADD CONSTRAINT "GenerationJob_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


