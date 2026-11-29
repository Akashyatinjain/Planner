import { prisma } from "@/lib/db";

export const placeRepository = {
  /**
   * Upsert a verified or resolved canonical place reference by provider + externalId.
   */
  async upsertPlaceReference(input) {
    return prisma.placeReference.upsert({
      where: {
        provider_externalId: {
          provider: input.provider,
          externalId: input.externalId,
        },
      },
      update: {
        canonicalName: input.canonicalName,
        formattedAddress: input.formattedAddress ?? null,
        city: input.city ?? null,
        state: input.state ?? null,
        country: input.country ?? null,
        latitude: input.latitude,
        longitude: input.longitude,
        timezone: input.timezone ?? null,
        category: input.category ?? null,
        openingHoursJson: input.openingHoursJson ?? undefined,
        weeklyClosedDays: input.weeklyClosedDays ?? [],
        rating: input.rating ?? null,
        reviewCount: input.reviewCount ?? null,
        estimatedDurationMin: input.estimatedDurationMin ?? null,
        accessibilitySummary: input.accessibilitySummary ?? null,
        sourceUrl: input.sourceUrl ?? null,
        verificationStatus: input.verificationStatus ?? "UNVERIFIED",
        retrievedAt: input.retrievedAt ?? new Date(),
        expiresAt: input.expiresAt ?? null,
      },
      create: {
        provider: input.provider,
        externalId: input.externalId,
        canonicalName: input.canonicalName,
        formattedAddress: input.formattedAddress ?? null,
        city: input.city ?? null,
        state: input.state ?? null,
        country: input.country ?? null,
        latitude: input.latitude,
        longitude: input.longitude,
        timezone: input.timezone ?? null,
        category: input.category ?? null,
        openingHoursJson: input.openingHoursJson ?? undefined,
        weeklyClosedDays: input.weeklyClosedDays ?? [],
        rating: input.rating ?? null,
        reviewCount: input.reviewCount ?? null,
        estimatedDurationMin: input.estimatedDurationMin ?? null,
        accessibilitySummary: input.accessibilitySummary ?? null,
        sourceUrl: input.sourceUrl ?? null,
        verificationStatus: input.verificationStatus ?? "UNVERIFIED",
        retrievedAt: input.retrievedAt ?? new Date(),
        expiresAt: input.expiresAt ?? null,
      },
    });
  },

  async findById(id) {
    return prisma.placeReference.findUnique({
      where: { id },
      include: {
        travelFacts: {
          orderBy: { retrievedAt: "desc" },
          take: 20,
        },
      },
    });
  },

  async recordFacts(facts) {
    if (!Array.isArray(facts) || facts.length === 0) return { count: 0 };
    return prisma.travelFact.createMany({
      data: facts.map((fact) => ({
        placeReferenceId: fact.placeReferenceId ?? null,
        tripId: fact.tripId ?? null,
        destinationSlug: fact.destinationSlug ?? null,
        factType: fact.factType,
        valueJson: fact.valueJson ?? {},
        numericValue: fact.numericValue ?? null,
        currency: fact.currency ?? null,
        sourceProvider: fact.sourceProvider,
        externalId: fact.externalId ?? null,
        sourceUrl: fact.sourceUrl ?? null,
        verificationStatus: fact.verificationStatus ?? "UNVERIFIED",
        retrievedAt: fact.retrievedAt ?? new Date(),
        expiresAt: fact.expiresAt ?? null,
      })),
    });
  },

  /**
   * Purge expired travel facts past retention limit.
   */
  async purgeExpiredFacts(now = new Date()) {
    return prisma.travelFact.deleteMany({
      where: {
        expiresAt: { lt: now },
      },
    });
  },
};
