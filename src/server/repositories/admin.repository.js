import { prisma } from "@/lib/db";
import { normalizeDecimal } from "./base";

export const adminRepository = {
  async getAnalyticsOverview({ days = 30 } = {}) {
    const since = new Date(Date.now() - days * 86_400_000);

    const [
      totalUsers,
      activeUsers,
      totalTrips,
      tripsByStatus,
      jobsByStatus,
      usageAgg,
      usageByProvider,
      recentFailedJobs,
    ] = await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.user.count({
        where: {
          deletedAt: null,
          isDisabled: false,
          OR: [{ ownedTrips: { some: { updatedAt: { gte: since } } } }, { updatedAt: { gte: since } }],
        },
      }),
      prisma.trip.count(),
      prisma.trip.groupBy({
        by: ["status"],
        _count: { id: true },
      }),
      prisma.generationJob.groupBy({
        by: ["status"],
        _count: { id: true },
      }),
      prisma.apiUsageLog.aggregate({
        where: { createdAt: { gte: since } },
        _count: { id: true },
        _sum: {
          promptTokens: true,
          completionTokens: true,
          estimatedCostUsd: true,
        },
        _avg: { latencyMs: true },
      }),
      prisma.apiUsageLog.groupBy({
        by: ["provider", "success"],
        where: { createdAt: { gte: since } },
        _count: { id: true },
        _sum: {
          promptTokens: true,
          completionTokens: true,
          estimatedCostUsd: true,
        },
      }),
      prisma.generationJob.findMany({
        where: { status: "FAILED" },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: {
          id: true,
          tripId: true,
          status: true,
          errorCode: true,
          errorMessage: true,
          attempts: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      periodDays: days,
      users: { total: totalUsers, active: activeUsers },
      trips: {
        total: totalTrips,
        byStatus: tripsByStatus.map((r) => ({ status: r.status, count: r._count.id })),
      },
      jobs: {
        byStatus: jobsByStatus.map((r) => ({ status: r.status, count: r._count.id })),
        recentFailed: recentFailedJobs,
      },
      apiUsage: {
        totalCalls: usageAgg._count.id || 0,
        promptTokens: usageAgg._sum.promptTokens || 0,
        completionTokens: usageAgg._sum.completionTokens || 0,
        estimatedCostUsd: normalizeDecimal(usageAgg._sum.estimatedCostUsd || 0),
        avgLatencyMs: Math.round(usageAgg._avg.latencyMs || 0),
        byProvider: usageByProvider.map((p) => ({
          provider: p.provider,
          success: p.success,
          calls: p._count.id,
          tokens: (p._sum.promptTokens || 0) + (p._sum.completionTokens || 0),
          costUsd: normalizeDecimal(p._sum.estimatedCostUsd || 0),
        })),
      },
    };
  },

  /**
   * Return anonymized trip telemetry for /admin/trips without exposing private itinerary details.
   */
  async listAnonymizedTrips({ page = 1, limit = 25, status } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 25));
    const where = status && status !== "ALL" ? { status } : {};

    const [total, trips] = await Promise.all([
      prisma.trip.count({ where }),
      prisma.trip.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        select: {
          id: true,
          destinationCountry: true,
          durationDays: true,
          currency: true,
          totalBudget: true,
          estimatedTotalCost: true,
          status: true,
          travelStyle: true,
          pace: true,
          createdAt: true,
          _count: { select: { days: true, activities: true, members: true, expenses: true } },
        },
      }),
    ]);

    return {
      items: trips.map((t) => ({
        id: t.id,
        country: t.destinationCountry || "Unspecified",
        durationDays: t.durationDays,
        currency: t.currency,
        totalBudget: normalizeDecimal(t.totalBudget),
        estimatedTotalCost: normalizeDecimal(t.estimatedTotalCost),
        status: t.status,
        travelStyle: t.travelStyle,
        pace: t.pace,
        counts: t._count,
        createdAt: t.createdAt,
      })),
      total,
      page: safePage,
      limit: safeLimit,
    };
  },

  async listSystemAuditLogs({ page = 1, limit = 40, action } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 40));
    const where = action ? { action: { contains: action, mode: "insensitive" } } : {};

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          tripId: true,
          userId: true,
          details: true,
          createdAt: true,
        },
      }),
    ]);

    return { items: logs, total, page: safePage, limit: safeLimit };
  },
};
