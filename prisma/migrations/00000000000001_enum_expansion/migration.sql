-- CreateEnum
CREATE TYPE "GenerationJobStatus" AS ENUM ('QUEUED', 'FETCHING_DATA', 'VERIFYING_PLACES', 'OPTIMIZING_ROUTES', 'GENERATING', 'VALIDATING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TransportLegType" AS ENUM ('OUTBOUND', 'LOCAL', 'RETURN');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('PENDING', 'APPLIED', 'REJECTED', 'EXPIRED');

-- AlterEnum
ALTER TYPE "TripStatus" ADD VALUE 'ARCHIVED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "VerificationStatus" ADD VALUE 'UNVERIFIED';
ALTER TYPE "VerificationStatus" ADD VALUE 'STALE';

