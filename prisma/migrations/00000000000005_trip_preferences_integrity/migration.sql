ALTER TABLE "Trip" ADD COLUMN "preferredEndTime" TEXT, ADD COLUMN "creationKey" TEXT;
CREATE UNIQUE INDEX "Trip_creationKey_key" ON "Trip"("creationKey");
