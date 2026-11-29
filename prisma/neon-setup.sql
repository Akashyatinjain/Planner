-- TripCraft AI initial setup for a new PostgreSQL database (Neon).
-- Select the branch and database from DATABASE_URL in the SQL Editor.
-- Run the whole file in one go. The transaction rolls back if a statement fails.
-- Creates the Prisma schema and destination catalog.

BEGIN;
SET LOCAL search_path TO public;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "GlobalRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "TripRole" AS ENUM ('OWNER', 'EDITOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('DRAFT', 'PLANNING', 'UPCOMING', 'ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('VERIFIED', 'ESTIMATED', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "TimeSlot" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING');

-- CreateEnum
CREATE TYPE "BudgetCategoryType" AS ENUM ('TRANSPORTATION', 'ACCOMMODATION', 'FOOD', 'LOCAL_TRAVEL', 'ACTIVITIES', 'ENTRY_TICKETS', 'SHOPPING', 'EMERGENCY_FUND', 'MISCELLANEOUS');

-- CreateEnum
CREATE TYPE "SplitMethod" AS ENUM ('EQUAL', 'EXACT', 'PERCENTAGE', 'SHARES');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING', 'CONFIRMED');

-- CreateEnum
CREATE TYPE "VoteTargetType" AS ENUM ('DESTINATION', 'ACTIVITY');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('INVITATION', 'COMMENT', 'ITINERARY_UPDATE', 'BUDGET_WARNING', 'SETTLEMENT', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ChatRole" AS ENUM ('USER', 'ASSISTANT', 'SYSTEM');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "emailVerified" TIMESTAMP(3),
    "passwordHash" TEXT,
    "image" TEXT,
    "bio" TEXT,
    "homeCity" TEXT,
    "role" "GlobalRole" NOT NULL DEFAULT 'USER',
    "isDisabled" BOOLEAN NOT NULL DEFAULT false,
    "preferredCurrency" TEXT NOT NULL DEFAULT 'INR',
    "preferredLanguage" TEXT NOT NULL DEFAULT 'en',
    "defaultBudget" DECIMAL(12,2),
    "travelInterests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredTransport" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "dietaryPreferences" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "accommodationPrefs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notificationPrefs" JSONB NOT NULL DEFAULT '{"emailInvitations":true,"emailItineraryUpdates":true,"emailBudgetWarnings":true,"inAppAll":true}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Destination" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "state" TEXT,
    "city" TEXT,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "coverImage" TEXT NOT NULL,
    "galleryImages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "bestSeason" TEXT NOT NULL,
    "bestMonths" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recommendedDays" INTEGER NOT NULL DEFAULT 4,
    "avgDailyCostLow" DECIMAL(12,2) NOT NULL,
    "avgDailyCostMid" DECIMAL(12,2) NOT NULL,
    "avgDailyCostHigh" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "topAttractions" JSONB NOT NULL DEFAULT '[]',
    "transportOptions" JSONB NOT NULL DEFAULT '[]',
    "accommodationTips" JSONB NOT NULL DEFAULT '[]',
    "localFood" JSONB NOT NULL DEFAULT '[]',
    "accessibilityScore" INTEGER NOT NULL DEFAULT 3,
    "popularityScore" INTEGER NOT NULL DEFAULT 80,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "isIndian" BOOLEAN NOT NULL DEFAULT false,
    "isTrending" BOOLEAN NOT NULL DEFAULT false,
    "dataSourceLabel" TEXT NOT NULL DEFAULT 'Curated Editorial Guide',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Destination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WishlistItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "destinationId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trip" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "coverImage" TEXT,
    "originName" TEXT NOT NULL,
    "originLat" DOUBLE PRECISION,
    "originLng" DOUBLE PRECISION,
    "destinationName" TEXT NOT NULL,
    "destinationCountry" TEXT,
    "destinationCity" TEXT,
    "destinationLat" DOUBLE PRECISION,
    "destinationLng" DOUBLE PRECISION,
    "additionalDestinations" JSONB NOT NULL DEFAULT '[]',
    "isRoundTrip" BOOLEAN NOT NULL DEFAULT true,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "flexibleDates" BOOLEAN NOT NULL DEFAULT false,
    "durationDays" INTEGER NOT NULL,
    "arrivalTime" TEXT,
    "departureTime" TEXT,
    "travellerType" TEXT NOT NULL DEFAULT 'SOLO',
    "adultsCount" INTEGER NOT NULL DEFAULT 1,
    "childrenCount" INTEGER NOT NULL DEFAULT 0,
    "totalBudget" DECIMAL(12,2) NOT NULL,
    "estimatedTotalCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "isPerPersonBudget" BOOLEAN NOT NULL DEFAULT false,
    "travelStyle" TEXT NOT NULL DEFAULT 'STANDARD',
    "includesTransport" BOOLEAN NOT NULL DEFAULT false,
    "includesAccommodation" BOOLEAN NOT NULL DEFAULT true,
    "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "transportModes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "accommodationPrefs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pace" TEXT NOT NULL DEFAULT 'BALANCED',
    "accessibilityNeeds" TEXT,
    "dietaryPrefs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "mustVisit" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "placesToAvoid" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxDailyTravelMinutes" INTEGER,
    "preferredWakeTime" TEXT,
    "additionalInstructions" TEXT,
    "status" "TripStatus" NOT NULL DEFAULT 'PLANNING',
    "shareToken" TEXT,
    "shareEnabled" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "aiMetadata" JSONB,
    "packingList" JSONB NOT NULL DEFAULT '[]',
    "travelTips" JSONB NOT NULL DEFAULT '[]',
    "warnings" JSONB NOT NULL DEFAULT '[]',
    "assumptions" JSONB NOT NULL DEFAULT '[]',
    "ownerId" TEXT NOT NULL,
    "destinationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripMember" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "TripRole" NOT NULL DEFAULT 'VIEWER',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripInvitation" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "email" TEXT,
    "token" TEXT NOT NULL,
    "role" "TripRole" NOT NULL DEFAULT 'EDITOR',
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "invitedById" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItineraryDay" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "estimatedCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "estimatedTravelTimeMin" INTEGER NOT NULL DEFAULT 0,
    "routeDistanceKm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "routeDurationMin" INTEGER NOT NULL DEFAULT 0,
    "routePolyline" JSONB,
    "isOptimized" BOOLEAN NOT NULL DEFAULT false,
    "weatherSnapshot" JSONB,

    CONSTRAINT "ItineraryDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "activityType" TEXT NOT NULL DEFAULT 'SIGHTSEEING',
    "placeId" TEXT,
    "locationName" TEXT NOT NULL,
    "address" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "startTime" TEXT,
    "endTime" TEXT,
    "durationMinutes" INTEGER NOT NULL DEFAULT 60,
    "estimatedCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "costBasis" TEXT,
    "transportationMode" TEXT,
    "distanceFromPrevKm" DOUBLE PRECISION,
    "travelTimeFromPrevMin" INTEGER,
    "openingHours" TEXT,
    "bookingUrl" TEXT,
    "sourceReferences" JSONB NOT NULL DEFAULT '[]',
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'ESTIMATED',
    "imageUrl" TEXT,
    "notes" TEXT,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "timeSlot" "TimeSlot" NOT NULL DEFAULT 'MORNING',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItineraryVersion" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ItineraryVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BudgetCategory" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "category" "BudgetCategoryType" NOT NULL,
    "allocatedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "warningThreshold" INTEGER NOT NULL DEFAULT 80,

    CONSTRAINT "BudgetCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "convertedAmount" DECIMAL(12,2) NOT NULL,
    "baseCurrency" TEXT NOT NULL DEFAULT 'INR',
    "exchangeRate" DECIMAL(18,8) NOT NULL DEFAULT 1,
    "rateDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "category" "BudgetCategoryType" NOT NULL DEFAULT 'MISCELLANEOUS',
    "paidById" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "expenseDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receiptUrl" TEXT,
    "splitMethod" "SplitMethod" NOT NULL DEFAULT 'EQUAL',
    "isShared" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseSplit" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "owedAmount" DECIMAL(12,2) NOT NULL,
    "shareValue" DECIMAL(12,4) NOT NULL DEFAULT 1,

    CONSTRAINT "ExpenseSplit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settlement" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "SettlementStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "settledAt" TIMESTAMP(3),
    "confirmedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Settlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Comment" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "activityId" TEXT,
    "userId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "parentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vote" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "targetType" "VoteTargetType" NOT NULL,
    "targetId" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PackingItem" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Essentials',
    "isPacked" BOOLEAN NOT NULL DEFAULT false,
    "assignedToId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PackingItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SharedNote" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "updatedById" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SharedNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "fileUrl" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "fileSizeBytes" INTEGER NOT NULL,
    "publicId" TEXT,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tripId" TEXT,
    "type" "NotificationType" NOT NULL DEFAULT 'SYSTEM',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "actionUrl" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tripId" TEXT,
    "role" "ChatRole" NOT NULL,
    "content" TEXT NOT NULL,
    "toolCalls" JSONB,
    "proposedAction" JSONB,
    "actionStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "tripId" TEXT,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiUsageLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "tripId" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "promptTokens" INTEGER NOT NULL DEFAULT 0,
    "completionTokens" INTEGER NOT NULL DEFAULT 0,
    "estimatedCostUsd" DECIMAL(10,6) NOT NULL DEFAULT 0,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiUsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "Account"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "VerificationToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "VerificationToken"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_token_key" ON "PasswordResetToken"("token");

-- CreateIndex
CREATE INDEX "PasswordResetToken_email_idx" ON "PasswordResetToken"("email");

-- CreateIndex
CREATE INDEX "PasswordResetToken_token_idx" ON "PasswordResetToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "Destination_slug_key" ON "Destination"("slug");

-- CreateIndex
CREATE INDEX "Destination_slug_idx" ON "Destination"("slug");

-- CreateIndex
CREATE INDEX "Destination_country_idx" ON "Destination"("country");

-- CreateIndex
CREATE INDEX "Destination_isFeatured_idx" ON "Destination"("isFeatured");

-- CreateIndex
CREATE INDEX "Destination_isTrending_idx" ON "Destination"("isTrending");

-- CreateIndex
CREATE INDEX "WishlistItem_userId_idx" ON "WishlistItem"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "WishlistItem_userId_destinationId_key" ON "WishlistItem"("userId", "destinationId");

-- CreateIndex
CREATE UNIQUE INDEX "Trip_shareToken_key" ON "Trip"("shareToken");

-- CreateIndex
CREATE INDEX "Trip_ownerId_idx" ON "Trip"("ownerId");

-- CreateIndex
CREATE INDEX "Trip_status_idx" ON "Trip"("status");

-- CreateIndex
CREATE INDEX "Trip_startDate_idx" ON "Trip"("startDate");

-- CreateIndex
CREATE INDEX "Trip_shareToken_idx" ON "Trip"("shareToken");

-- CreateIndex
CREATE INDEX "TripMember_userId_idx" ON "TripMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TripMember_tripId_userId_key" ON "TripMember"("tripId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "TripInvitation_token_key" ON "TripInvitation"("token");

-- CreateIndex
CREATE INDEX "TripInvitation_tripId_idx" ON "TripInvitation"("tripId");

-- CreateIndex
CREATE INDEX "TripInvitation_token_idx" ON "TripInvitation"("token");

-- CreateIndex
CREATE INDEX "TripInvitation_email_idx" ON "TripInvitation"("email");

-- CreateIndex
CREATE INDEX "ItineraryDay_tripId_idx" ON "ItineraryDay"("tripId");

-- CreateIndex
CREATE UNIQUE INDEX "ItineraryDay_tripId_dayNumber_key" ON "ItineraryDay"("tripId", "dayNumber");

-- CreateIndex
CREATE INDEX "Activity_dayId_sortOrder_idx" ON "Activity"("dayId", "sortOrder");

-- CreateIndex
CREATE INDEX "Activity_tripId_idx" ON "Activity"("tripId");

-- CreateIndex
CREATE INDEX "ItineraryVersion_tripId_versionNumber_idx" ON "ItineraryVersion"("tripId", "versionNumber");

-- CreateIndex
CREATE INDEX "BudgetCategory_tripId_idx" ON "BudgetCategory"("tripId");

-- CreateIndex
CREATE UNIQUE INDEX "BudgetCategory_tripId_category_key" ON "BudgetCategory"("tripId", "category");

-- CreateIndex
CREATE INDEX "Expense_tripId_idx" ON "Expense"("tripId");

-- CreateIndex
CREATE INDEX "Expense_paidById_idx" ON "Expense"("paidById");

-- CreateIndex
CREATE INDEX "Expense_expenseDate_idx" ON "Expense"("expenseDate");

-- CreateIndex
CREATE INDEX "ExpenseSplit_userId_idx" ON "ExpenseSplit"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseSplit_expenseId_userId_key" ON "ExpenseSplit"("expenseId", "userId");

-- CreateIndex
CREATE INDEX "Settlement_tripId_idx" ON "Settlement"("tripId");

-- CreateIndex
CREATE INDEX "Settlement_fromUserId_idx" ON "Settlement"("fromUserId");

-- CreateIndex
CREATE INDEX "Settlement_toUserId_idx" ON "Settlement"("toUserId");

-- CreateIndex
CREATE INDEX "Comment_tripId_idx" ON "Comment"("tripId");

-- CreateIndex
CREATE INDEX "Comment_activityId_idx" ON "Comment"("activityId");

-- CreateIndex
CREATE INDEX "Vote_tripId_idx" ON "Vote"("tripId");

-- CreateIndex
CREATE UNIQUE INDEX "Vote_tripId_userId_targetType_targetId_key" ON "Vote"("tripId", "userId", "targetType", "targetId");

-- CreateIndex
CREATE INDEX "PackingItem_tripId_idx" ON "PackingItem"("tripId");

-- CreateIndex
CREATE INDEX "SharedNote_tripId_idx" ON "SharedNote"("tripId");

-- CreateIndex
CREATE INDEX "Document_tripId_idx" ON "Document"("tripId");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_idx" ON "Notification"("userId", "isRead");

-- CreateIndex
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- CreateIndex
CREATE INDEX "ChatMessage_userId_tripId_idx" ON "ChatMessage"("userId", "tripId");

-- CreateIndex
CREATE INDEX "ChatMessage_createdAt_idx" ON "ChatMessage"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_tripId_idx" ON "AuditLog"("tripId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "ApiUsageLog_provider_idx" ON "ApiUsageLog"("provider");

-- CreateIndex
CREATE INDEX "ApiUsageLog_createdAt_idx" ON "ApiUsageLog"("createdAt");

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "Destination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "Destination"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripMember" ADD CONSTRAINT "TripMember_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripMember" ADD CONSTRAINT "TripMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripInvitation" ADD CONSTRAINT "TripInvitation_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripInvitation" ADD CONSTRAINT "TripInvitation_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItineraryDay" ADD CONSTRAINT "ItineraryDay_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "ItineraryDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItineraryVersion" ADD CONSTRAINT "ItineraryVersion_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItineraryVersion" ADD CONSTRAINT "ItineraryVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetCategory" ADD CONSTRAINT "BudgetCategory_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseSplit" ADD CONSTRAINT "ExpenseSplit_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseSplit" ADD CONSTRAINT "ExpenseSplit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackingItem" ADD CONSTRAINT "PackingItem_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackingItem" ADD CONSTRAINT "PackingItem_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackingItem" ADD CONSTRAINT "PackingItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SharedNote" ADD CONSTRAINT "SharedNote_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SharedNote" ADD CONSTRAINT "SharedNote_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiUsageLog" ADD CONSTRAINT "ApiUsageLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiUsageLog" ADD CONSTRAINT "ApiUsageLog_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Starter destination catalog from prisma/seed.js.
INSERT INTO "Destination" ("id", "slug", "name", "country", "state", "city", "summary", "description", "coverImage", "galleryImages", "latitude", "longitude", "bestSeason", "bestMonths", "recommendedDays", "avgDailyCostLow", "avgDailyCostMid", "avgDailyCostHigh", "currency", "categories", "tags", "topAttractions", "transportOptions", "accommodationTips", "localFood", "accessibilityScore", "popularityScore", "isFeatured", "isIndian", "isTrending", "dataSourceLabel", "updatedAt")
SELECT "id", "slug", "name", "country", "state", "city", "summary", "description", "coverImage", "galleryImages", "latitude", "longitude", "bestSeason", "bestMonths", "recommendedDays", "avgDailyCostLow", "avgDailyCostMid", "avgDailyCostHigh", "currency", "categories", "tags", "topAttractions", "transportOptions", "accommodationTips", "localFood", "accessibilityScore", "popularityScore", "isFeatured", "isIndian", "isTrending", "dataSourceLabel", CURRENT_TIMESTAMP
FROM jsonb_populate_recordset(NULL::"Destination", $catalog$[
{"id":"catalog-manali-himachal-pradesh","slug":"manali-himachal-pradesh","name":"Manali","country":"India","state":"Himachal Pradesh","city":"Manali","summary":"Snow-dusted Himalayan valleys, pine forests, river cafés, and high-altitude mountain passes.","description":"Nestled in the Kullu Valley along the Beas River, Manali blends adventure sports in Solang Valley, calm cedar forests in Old Manali, hot springs in Vashisht, and gateway access to the Atal Tunnel and Lahaul.","coverImage":"https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1593181629936-11c609b8db9b?auto=format&fit=crop&w=1200&q=80"],"latitude":32.2432,"longitude":77.1892,"bestSeason":"March – June, October – February","bestMonths":["March","April","May","June","October","December","January"],"recommendedDays":5,"avgDailyCostLow":1800,"avgDailyCostMid":4200,"avgDailyCostHigh":9500,"currency":"INR","categories":["Mountains","Adventure","Nature","Road trips"],"tags":["Weekend getaway","Budget-friendly","Snow","Himalayas","Trekking"],"topAttractions":[{"name":"Solang Valley","category":"Adventure","description":"Paragliding, cable car, and snow activities."},{"name":"Hadimba Devi Temple","category":"Culture","description":"16th-century cedar pagoda temple in Dhungri forest."},{"name":"Old Manali & Manu Temple","category":"Local food","description":"Riverside cafés, artisan bakeries, and village trails."},{"name":"Atal Tunnel & Sissu","category":"Mountains","description":"High-altitude engineering marvel opening to Lahaul Valley."}],"transportOptions":[{"mode":"Bus","note":"Overnight Volvo buses from Delhi & Chandigarh (~12 hrs from Delhi)."},{"mode":"Flight","note":"Bhuntar Airport (Kullu) ~50 km away with regional flights."},{"mode":"Rental scooter","note":"Ideal for Old Manali, Vashisht, and Solang day trips."}],"accommodationTips":[{"tier":"Budget","note":"Backpacker hostels in Old Manali and Vashisht."},{"tier":"Standard","note":"Boutique mountain cottages along Log Huts Road."},{"tier":"Luxury","note":"Himalayan spa resorts along Naggar Road."}],"localFood":[{"name":"Siddu","note":"Steamed wheat bread stuffed with walnut/poppy paste and served with ghee."},{"name":"Himalayan Trout","note":"Pan-seared river trout from the Beas valley."},{"name":"Dham","note":"Traditional Himachali festive thali."}],"accessibilityScore":3,"popularityScore":95,"isFeatured":true,"isIndian":true,"isTrending":true,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"},
{"id":"catalog-jaipur-rajasthan","slug":"jaipur-rajasthan","name":"Jaipur","country":"India","state":"Rajasthan","city":"Jaipur","summary":"The Pink City of sandstone palaces, hilltop forts, vibrant bazaars, and royal heritage.","description":"Rajasthan's capital offers monumental Rajput architecture from Amber Fort and Hawa Mahal to astronomical marvels at Jantar Mantar, paired with bustling jewelry, textile, and street food lanes.","coverImage":"https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=1200&q=80"],"latitude":26.9124,"longitude":75.7873,"bestSeason":"October – March","bestMonths":["October","November","December","January","February","March"],"recommendedDays":4,"avgDailyCostLow":2000,"avgDailyCostMid":4800,"avgDailyCostHigh":14000,"currency":"INR","categories":["History","Culture","Photography","Shopping","Local food"],"tags":["Heritage","Family-friendly","Weekend getaway","Royal forts"],"topAttractions":[{"name":"Amber Fort","category":"History","description":"Hilltop marble and sandstone fortress overlooking Maota Lake."},{"name":"Hawa Mahal","category":"Photography","description":"Iconic 953-window honeycomb facade in the old walled city."},{"name":"City Palace & Jantar Mantar","category":"Culture","description":"Royal courtyard museums and UNESCO astronomical observatory."},{"name":"Nahargarh Fort","category":"Photography","description":"Panoramic sunset views above the Pink City."}],"transportOptions":[{"mode":"Train","note":"Shatabdi & Vande Bharat connections from Delhi (~4.5 hrs)."},{"mode":"Flight","note":"Jaipur International Airport (JAI) with domestic and global links."},{"mode":"Public transportation","note":"Jaipur Metro plus app-based cabs and auto-rickshaws."}],"accommodationTips":[{"tier":"Budget","note":"Heritage hostels near MI Road and Bani Park."},{"tier":"Standard","note":"Restored havelis with courtyard dining."},{"tier":"Luxury","note":"Palace hotels in Rambagh and Civil Lines."}],"localFood":[{"name":"Dal Baati Churma","note":"Signature Rajasthani baked wheat balls with spiced lentils."},{"name":"Pyaaz Kachori","note":"Crispy spiced onion pastry served hot at breakfast."},{"name":"Ghevar","note":"Honeycomb festive dessert topped with saffron cream."}],"accessibilityScore":4,"popularityScore":93,"isFeatured":true,"isIndian":true,"isTrending":true,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"},
{"id":"catalog-goa-india","slug":"goa-india","name":"Goa","country":"India","state":"Goa","city":"Panaji","summary":"Golden Arabian Sea coastlines, Portuguese-era Latin quarters, spice plantations, and coastal seafood.","description":"Whether chasing quiet coves in Agonda and Palolem in South Goa or exploring Fontainhas, Chapora Fort, and lively beach cafés in the north, Goa delivers effortless coastal balance.","coverImage":"https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1200&q=80"],"latitude":15.2993,"longitude":74.124,"bestSeason":"November – February","bestMonths":["November","December","January","February"],"recommendedDays":5,"avgDailyCostLow":2200,"avgDailyCostMid":5200,"avgDailyCostHigh":13000,"currency":"INR","categories":["Beaches","Relaxation","Nightlife","Local food","Culture"],"tags":["Beach","Friends","Romantic","Coastal road trip"],"topAttractions":[{"name":"Fontainhas Latin Quarter","category":"Culture","description":"Colorful Portuguese-era streets and heritage bakeries in Panaji."},{"name":"Palolem & Agonda Beaches","category":"Beaches","description":"Crescent bays ideal for kayaking and calm sunsets."},{"name":"Basilica of Bom Jesus","category":"History","description":"UNESCO Baroque landmark in Old Goa."},{"name":"Dudhsagar Falls","category":"Nature","description":"Four-tiered waterfall on the Goa-Karnataka border."}],"transportOptions":[{"mode":"Flight","note":"GOI (Dabolim) and GOX (Mopa) airports serve South and North Goa."},{"mode":"Rental scooter","note":"Most flexible way to hop between beaches and villages."}],"accommodationTips":[{"tier":"Budget","note":"Hostels and guesthouses in Anjuna, Vagator, and Palolem."},{"tier":"Standard","note":"Boutique beach cottages in Ashwem and Colva."},{"tier":"Luxury","note":"Beachfront resorts in South Goa (Cavelossim, Benaulim)."}],"localFood":[{"name":"Goan Fish Curry & Rice","note":"Tangy coconut-kokum curry with fresh catch."},{"name":"Bebinca","note":"Traditional layered coconut milk dessert."},{"name":"Poi Bread & Ros Omelette","note":"Iconic Goan street breakfast and late-evening staple."}],"accessibilityScore":4,"popularityScore":96,"isFeatured":true,"isIndian":true,"isTrending":true,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"},
{"id":"catalog-rishikesh-uttarakhand","slug":"rishikesh-uttarakhand","name":"Rishikesh","country":"India","state":"Uttarakhand","city":"Rishikesh","summary":"Himalayan foothills, emerald Ganges rapids, suspension bridges, yoga ashrams, and evening Ganga Aarti.","description":"Perched where the sacred Ganga leaves the Shivalik mountains, Rishikesh pairs white-water rafting and forest waterfalls with serene river ghats and mindful retreats.","coverImage":"https://images.unsplash.com/photo-1589793907316-f94025b46850?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1589793907316-f94025b46850?auto=format&fit=crop&w=1200&q=80"],"latitude":30.0869,"longitude":78.2676,"bestSeason":"September – November, February – May","bestMonths":["February","March","April","September","October","November"],"recommendedDays":3,"avgDailyCostLow":1500,"avgDailyCostMid":3600,"avgDailyCostHigh":8500,"currency":"INR","categories":["Adventure","Religious places","Relaxation","Nature"],"tags":["Weekend getaway","Budget-friendly","River rafting","Spiritual"],"topAttractions":[{"name":"Triveni Ghat Ganga Aarti","category":"Religious places","description":"Evening river lamps and devotional music."},{"name":"Shivpuri Rafting Stretch","category":"Adventure","description":"16 km Grade II–III rapids down to Laxman Jhula."},{"name":"Neer Garh Waterfall","category":"Nature","description":"Multi-tiered forest waterfall hike above Tapovan."}],"transportOptions":[{"mode":"Flight","note":"Jolly Grant Airport (Dehradun) ~20 km from Tapovan."},{"mode":"Train","note":"Yog Nagari Rishikesh & Haridwar railheads."}],"accommodationTips":[{"tier":"Budget","note":"Riverside hostels in Tapovan."},{"tier":"Standard","note":"Yoga retreat guesthouses near Ram Jhula."},{"tier":"Luxury","note":"Himalayan wellness resorts in Narendra Nagar & Shivpuri."}],"localFood":[{"name":"Aloo Poori & Chole","note":"Classic ghat-side vegetarian breakfast."},{"name":"Herbal Ayurvedic Teas","note":"Served at Tapovan hillside cafés."}],"accessibilityScore":3,"popularityScore":89,"isFeatured":false,"isIndian":true,"isTrending":true,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"},
{"id":"catalog-munnar-kerala","slug":"munnar-kerala","name":"Munnar","country":"India","state":"Kerala","city":"Munnar","summary":"Rolling emerald tea plantations, misty Western Ghats peaks, and cool highland spice estates.","description":"At 1,600 meters in Kerala's Idukki district, Munnar surrounds travelers with sculpted tea terraces, Eravikulam National Park, Mattupetty Dam, and fragrant cardamom hills.","coverImage":"https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1200&q=80"],"latitude":10.0889,"longitude":77.0595,"bestSeason":"September – March","bestMonths":["September","October","November","December","January","February","March"],"recommendedDays":4,"avgDailyCostLow":1900,"avgDailyCostMid":4500,"avgDailyCostHigh":10500,"currency":"INR","categories":["Nature","Mountains","Wildlife","Relaxation","Photography"],"tags":["Romantic","Family-friendly","Hidden gems","Tea gardens"],"topAttractions":[{"name":"Eravikulam National Park","category":"Wildlife","description":"Home to endangered Nilgiri Tahr and Anamudi views."},{"name":"Kolukkumalai Tea Estate","category":"Nature","description":"World's highest orthodox tea plantation at sunrise."},{"name":"Tea Museum (KDHP)","category":"Culture","description":"History of Kerala highland tea processing."}],"transportOptions":[{"mode":"Flight","note":"Cochin International Airport (COK) ~110 km scenic drive."},{"mode":"Car","note":"Winding ghat roads with viewpoint stops at Cheeyappara Falls."}],"accommodationTips":[{"tier":"Budget","note":"Homestays in Chithirapuram and Pallivasal."},{"tier":"Standard","note":"Tea-estate cottages overlooking misty valleys."}],"localFood":[{"name":"Appam & Vegetable Stew","note":"Lacy fermented rice pancakes with coconut milk stew."},{"name":"Kerala Puttu & Kadala","note":"Steamed rice cylinders with spiced black chickpeas."}],"accessibilityScore":3,"popularityScore":88,"isFeatured":false,"isIndian":true,"isTrending":false,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"},
{"id":"catalog-kyoto-japan","slug":"kyoto-japan","name":"Kyoto","country":"Japan","state":"Kansai","city":"Kyoto","summary":"Ancient cedar shrines, bamboo groves, wooden machiya lanes, and refined seasonal kaiseki cuisine.","description":"Japan's cultural heartland balances over a thousand Buddhist temples and Shinto shrines—including Fushimi Inari, Kiyomizu-dera, and Arashiyama—with tranquil tea houses and riverside walks along the Kamogawa.","coverImage":"https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80"],"latitude":35.0116,"longitude":135.7681,"bestSeason":"March – May, October – November","bestMonths":["March","April","May","October","November"],"recommendedDays":5,"avgDailyCostLow":6500,"avgDailyCostMid":12500,"avgDailyCostHigh":26000,"currency":"INR","categories":["Culture","History","Photography","Local food","Religious places"],"tags":["International","Cherry blossoms","Autumn foliage","Architecture"],"topAttractions":[{"name":"Fushimi Inari Taisha","category":"Religious places","description":"Thousands of vermilion torii gates winding up Mount Inari."},{"name":"Arashiyama Bamboo Grove","category":"Nature","description":"Towering bamboo path and Tenryu-ji Zen gardens."},{"name":"Kiyomizu-dera & Higashiyama","category":"History","description":"Wooden hillside temple and preserved stone alleys."},{"name":"Nishiki Market","category":"Local food","description":"Five-block covered culinary arcade."}],"transportOptions":[{"mode":"Train","note":"Shinkansen (~2h 15m from Tokyo) and Haruka Express from Kansai Airport."},{"mode":"Public transportation","note":"ICOCA transit card works seamlessly on Kyoto subways and buses."}],"accommodationTips":[{"tier":"Budget","note":"Modern capsule hotels and guesthouses near Kyoto Station."},{"tier":"Standard","note":"Boutique machiya stays in Nakagyo and Gion."},{"tier":"Luxury","note":"Traditional ryokans with private onsen and kaiseki dinner."}],"localFood":[{"name":"Matcha Sweets & Uji Tea","note":"Stone-ground ceremonial matcha parfaits and wagashi."},{"name":"Yudofu & Kyoto Ramen","note":"Silky tofu hot pot in Nanzen-ji and rich broth bowls."}],"accessibilityScore":5,"popularityScore":97,"isFeatured":true,"isIndian":false,"isTrending":true,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"},
{"id":"catalog-bali-indonesia","slug":"bali-indonesia","name":"Bali","country":"Indonesia","state":"Bali","city":"Ubud","summary":"Terraced emerald rice paddies, volcanic peaks, clifftop sea temples, and warm tropical hospitality.","description":"From Ubud's artistic jungle heartland and Tegallalang terraces to Uluwatu's limestone cliffs and Nusa Penida's turquoise coves, Bali blends wellness, adventure, and culture.","coverImage":"https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80"],"latitude":-8.5069,"longitude":115.2625,"bestSeason":"April – October","bestMonths":["April","May","June","July","August","September","October"],"recommendedDays":6,"avgDailyCostLow":3800,"avgDailyCostMid":7800,"avgDailyCostHigh":19000,"currency":"INR","categories":["Beaches","Nature","Relaxation","Culture","Adventure"],"tags":["International","Romantic","Budget-friendly international","Island"],"topAttractions":[{"name":"Tegallalang Rice Terraces","category":"Nature","description":"Iconic tiered subak irrigation rice landscapes north of Ubud."},{"name":"Uluwatu Temple","category":"Culture","description":"Clifftop sea temple overlooking Indian Ocean swells."},{"name":"Mount Batur Sunrise Trek","category":"Adventure","description":"Early-morning volcano rim climb above Lake Batur."}],"transportOptions":[{"mode":"Flight","note":"Ngurah Rai International Airport (DPS) in Denpasar."},{"mode":"Car","note":"Private day drivers are affordable and stress-free between regions."}],"accommodationTips":[{"tier":"Budget","note":"Garden homestays in Ubud and Canggu."},{"tier":"Standard","note":"Jungle pool villas in Ubud."},{"tier":"Luxury","note":"Cliffside oceanfront resorts in Uluwatu and Nusa Dua."}],"localFood":[{"name":"Nasi Campur","note":"Fragrant rice platter with satay, tempeh, and sambal."},{"name":"Balinese Smoothie Bowls","note":"Tropical dragonfruit and mango bowls in Ubud cafés."}],"accessibilityScore":3,"popularityScore":95,"isFeatured":true,"isIndian":false,"isTrending":true,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"},
{"id":"catalog-interlaken-switzerland","slug":"interlaken-switzerland","name":"Interlaken","country":"Switzerland","state":"Bernese Oberland","city":"Interlaken","summary":"Glacial turquoise lakes framed by the Eiger, Mönch, and Jungfrau Alpine summits.","description":"Positioned between Lake Thun and Lake Brienz, Interlaken is Switzerland's scenic rail and outdoor base for Lauterbrunnen waterfalls, Grindelwald ridges, and Jungfraujoch.","coverImage":"https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?auto=format&fit=crop&w=1200&q=80"],"latitude":46.6863,"longitude":7.8632,"bestSeason":"June – September, December – March","bestMonths":["June","July","August","September","December","January","February"],"recommendedDays":5,"avgDailyCostLow":11500,"avgDailyCostMid":21000,"avgDailyCostHigh":38000,"currency":"INR","categories":["Mountains","Adventure","Nature","Photography"],"tags":["International","Alps","Scenic rail","Family-friendly"],"topAttractions":[{"name":"Lauterbrunnen Valley","category":"Nature","description":"72 cliff waterfalls including Staubbach and Trümmelbach Falls."},{"name":"Harder Kulm","category":"Photography","description":"Funicular viewpoint overlooking both lakes and Jungfrau peaks."},{"name":"Grindelwald First","category":"Adventure","description":"Cliff walk, alpine lakes, and mountain cable cars."}],"transportOptions":[{"mode":"Train","note":"Direct Swiss Federal Railway (SBB) trains from Zurich and Geneva."}],"accommodationTips":[{"tier":"Budget","note":"Alpine hostels in Interlaken Ost or Lauterbrunnen."},{"tier":"Standard","note":"Wooden chalet hotels near Lake Brienz."}],"localFood":[{"name":"Swiss Rösti & Fondue","note":"Crisp golden potato rösti and alpine melted cheese."}],"accessibilityScore":5,"popularityScore":91,"isFeatured":true,"isIndian":false,"isTrending":false,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"},
{"id":"catalog-lisbon-portugal","slug":"lisbon-portugal","name":"Lisbon","country":"Portugal","state":"Lisbon","city":"Lisbon","summary":"Sunlit terracotta rooftops, vintage yellow trams, tiled facades, and Atlantic cliffside day trips.","description":"Lisbon unfolds across seven coastal hills where historic Alfama alleys, miradouro viewpoints, pastel de nata bakeries, and fairy-tale palaces in nearby Sintra create an inviting European escape.","coverImage":"https://images.unsplash.com/photo-1585208798174-6cedd86e019a?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1585208798174-6cedd86e019a?auto=format&fit=crop&w=1200&q=80"],"latitude":38.7223,"longitude":-9.1393,"bestSeason":"April – June, September – October","bestMonths":["April","May","June","September","October"],"recommendedDays":4,"avgDailyCostLow":5500,"avgDailyCostMid":10500,"avgDailyCostHigh":21000,"currency":"INR","categories":["Culture","History","Local food","Photography","Hidden gems"],"tags":["International","Europe","Walkable","Coastal"],"topAttractions":[{"name":"Alfama & São Jorge Castle","category":"History","description":"Moorish-era hilltop quarter and panoramic river views."},{"name":"Belém Tower & Jerónimos","category":"Culture","description":"Maritime heritage along the Tagus waterfront."},{"name":"Sintra Day Trip","category":"Hidden gems","description":"Misty forest palaces 40 minutes away by train."}],"transportOptions":[{"mode":"Public transportation","note":"Lisbon Metro, historic Tram 28, and suburban trains to Sintra/Cascais."}],"accommodationTips":[{"tier":"Standard","note":"Boutique guesthouses in Chiado, Baixa, and Príncipe Real."}],"localFood":[{"name":"Pastel de Nata","note":"Warm caramelized custard tarts dusted with cinnamon."},{"name":"Bacalhau à Brás","note":"Classic Portuguese comfort dish with crispy potatoes and herbs."}],"accessibilityScore":3,"popularityScore":87,"isFeatured":false,"isIndian":false,"isTrending":true,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"},
{"id":"catalog-udaipur-rajasthan","slug":"udaipur-rajasthan","name":"Udaipur","country":"India","state":"Rajasthan","city":"Udaipur","summary":"Shimmering Aravalli lakes, white marble lakeside palaces, rooftop dining, and serene boat rides.","description":"Known as the City of Lakes, Udaipur wraps around Lake Pichola and Fateh Sagar Lake with ornate palaces, miniature art studios, and golden-hour views from Monsoon Palace.","coverImage":"https://images.unsplash.com/photo-1595658658481-d53d3f999875?auto=format&fit=crop&w=1200&q=80","galleryImages":["https://images.unsplash.com/photo-1595658658481-d53d3f999875?auto=format&fit=crop&w=1200&q=80"],"latitude":24.5854,"longitude":73.7125,"bestSeason":"September – March","bestMonths":["September","October","November","December","January","February","March"],"recommendedDays":3,"avgDailyCostLow":2100,"avgDailyCostMid":5200,"avgDailyCostHigh":16000,"currency":"INR","categories":["Culture","History","Relaxation","Photography"],"tags":["Romantic","Weekend getaway","Lakes","Heritage"],"topAttractions":[{"name":"City Palace Udaipur","category":"History","description":"Sprawling lakeside palace complex and museum."},{"name":"Lake Pichola Sunset Boat","category":"Relaxation","description":"Evening cruise past Jag Mandir and Lake Palace."},{"name":"Sajjangarh Monsoon Palace","category":"Photography","description":"Hilltop Aravalli sunset viewpoint."}],"transportOptions":[{"mode":"Flight","note":"Maharana Pratap Airport (UDR) ~22 km east."},{"mode":"Train","note":"Udaipur City railway station connects overnight to Delhi & Jaipur."}],"accommodationTips":[{"tier":"Standard","note":"Lakeside rooftop havelis in Lal Ghat and Chandpole."}],"localFood":[{"name":"Mirchi Vada & Dal Baati","note":"Mewari spiced snacks and traditional thalis."}],"accessibilityScore":4,"popularityScore":92,"isFeatured":false,"isIndian":true,"isTrending":true,"dataSourceLabel":"Curated Editorial Guide (Demo Data)"}
]$catalog$::jsonb);

COMMIT;
