import ical from "ical-generator";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { BadRequestError, NotFoundError } from "@/lib/errors";
import { recordAuditLog } from "@/lib/audit";
import { generateSecureToken, hashToken } from "@/server/security/tokens";
import { minorToMajor } from "@/server/repositories/base";

function escapeCsvCell(value) {
  const raw = String(value ?? "");
  // Prevent CSV spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export const shareExportService = {
  async listShareLinks(tripId) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    const links = await prisma.shareLink.findMany({
      where: { tripId, isRevoked: false },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        tokenPrefix: true,
        label: true,
        expiresAt: true,
        viewCount: true,
        lastViewedAt: true,
        createdAt: true,
      },
    });
    return { shareEnabled: trip.shareEnabled, links };
  },

  async createOrUpdateShareLink(tripId, userId, rawInput, originUrl = "") {
    await requireTripAccess(tripId, "EDITOR");
    const enabled = rawInput?.enabled !== undefined ? Boolean(rawInput.enabled) : true;
    const rotate = Boolean(rawInput?.rotate);
    const label = typeof rawInput?.label === "string" ? rawInput.label.trim().slice(0, 80) : null;
    const expiresInDays =
      rawInput?.expiresInDays != null ? Math.min(365, Math.max(1, Number(rawInput.expiresInDays))) : 30;

    if (!enabled) {
      await prisma.$transaction([
        prisma.trip.update({
          where: { id: tripId },
          data: { shareEnabled: false, shareToken: null },
        }),
        prisma.shareLink.updateMany({
          where: { tripId, isRevoked: false },
          data: { isRevoked: true },
        }),
      ]);
      await recordAuditLog({
        tripId,
        userId,
        action: "SHARE_LINKS_REVOKED",
        entityType: "Trip",
        entityId: tripId,
      });
      return { shareEnabled: false, shareUrl: null, shareToken: null };
    }

    const { rawToken, tokenHash } = generateSecureToken(32);
    const expiresAt = new Date(Date.now() + expiresInDays * 86_400_000);

    await prisma.$transaction(async (tx) => {
      if (rotate) {
        await tx.shareLink.updateMany({
          where: { tripId, isRevoked: false },
          data: { isRevoked: true },
        });
      }
      await tx.shareLink.create({
        data: {
          tripId,
          createdById: userId,
          tokenHash,
          tokenPrefix: rawToken.slice(0, 8),
          label: label || "Public Share Link",
          expiresAt,
        },
      });
      await tx.trip.update({
        where: { id: tripId },
        data: { shareEnabled: true, shareToken: null },
      });
    });

    await recordAuditLog({
      tripId,
      userId,
      action: rotate ? "SHARE_LINK_ROTATED" : "SHARE_LINK_CREATED",
      entityType: "ShareLink",
      entityId: tripId,
    });

    const baseUrl = originUrl || process.env.NEXT_PUBLIC_APP_URL || "";
    const shareUrl = baseUrl ? `${baseUrl}/share/${rawToken}` : `/share/${rawToken}`;

    return {
      shareEnabled: true,
      shareToken: rawToken,
      shareUrl,
      tokenPrefix: rawToken.slice(0, 8),
      expiresAt,
    };
  },

  async revokeShareLink(tripId, userId, linkId = null) {
    await requireTripAccess(tripId, "EDITOR");
    if (linkId) {
      const updated = await prisma.shareLink.updateMany({
        where: { id: linkId, tripId },
        data: { isRevoked: true },
      });
      if (updated.count === 0) throw new NotFoundError("Share link not found.");
      const remaining = await prisma.shareLink.count({
        where: { tripId, isRevoked: false },
      });
      if (remaining === 0) {
        await prisma.trip.update({ where: { id: tripId }, data: { shareEnabled: false } });
      }
      return { revoked: true };
    }

    await prisma.$transaction([
      prisma.shareLink.updateMany({ where: { tripId, isRevoked: false }, data: { isRevoked: true } }),
      prisma.trip.update({ where: { id: tripId }, data: { shareEnabled: false, shareToken: null } }),
    ]);
    await recordAuditLog({
      tripId,
      userId,
      action: "SHARE_LINKS_REVOKED",
      entityType: "Trip",
      entityId: tripId,
    });
    return { revoked: true };
  },

  async resolveSharedTrip(rawToken) {
    if (!rawToken || typeof rawToken !== "string") return null;
    const tokenHash = hashToken(rawToken);
    const now = new Date();

    const shareLink = await prisma.shareLink.findFirst({
      where: {
        tokenHash,
        isRevoked: false,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      include: {
        trip: {
          include: {
            days: {
              orderBy: { dayNumber: "asc" },
              include: { activities: { orderBy: { sortOrder: "asc" } } },
            },
            accommodations: {
              select: {
                id: true,
                name: true,
                address: true,
                checkInDate: true,
                checkOutDate: true,
              },
            },
          },
        },
      },
    });

    if (shareLink?.trip) {
      await prisma.shareLink
        .update({
          where: { id: shareLink.id },
          data: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
        })
        .catch(() => {});
      return shareLink.trip;
    }

    // Legacy fallback for previously created share tokens
    return prisma.trip.findFirst({
      where: { shareToken: rawToken, shareEnabled: true },
      include: {
        days: {
          orderBy: { dayNumber: "asc" },
          include: { activities: { orderBy: { sortOrder: "asc" } } },
        },
        accommodations: {
          select: {
            id: true,
            name: true,
            address: true,
            checkInDate: true,
            checkOutDate: true,
          },
        },
      },
    });
  },

  async exportTrip(tripId, format = "json") {
    await requireTripAccess(tripId, "VIEWER");
    const fmt = String(format || "json").toLowerCase();
    if (!["json", "csv", "ics"].includes(fmt)) {
      throw new BadRequestError("Unsupported export format. Choose json, csv, or ics.");
    }

    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        days: {
          orderBy: { dayNumber: "asc" },
          include: { activities: { orderBy: { sortOrder: "asc" } } },
        },
        accommodations: { orderBy: { checkInDate: "asc" } },
        transportSegments: { orderBy: { departureTime: "asc" } },
        expenses: { orderBy: { expenseDate: "desc" } },
      },
    });
    if (!trip) throw new NotFoundError("Trip not found.");

    if (fmt === "json") {
      const payload = {
        id: trip.id,
        title: trip.title,
        originName: trip.originName,
        destinationName: trip.destinationName,
        timezone: trip.timezone,
        startDate: trip.startDate,
        endDate: trip.endDate,
        durationDays: trip.durationDays,
        currency: trip.currency,
        totalBudget: trip.totalBudgetMinor > 0n ? minorToMajor(trip.totalBudgetMinor) : Number(trip.totalBudget),
        estimatedTotalCost:
          trip.estimatedTotalMinor > 0n
            ? minorToMajor(trip.estimatedTotalMinor)
            : Number(trip.estimatedTotalCost),
        days: trip.days.map((d) => ({
          dayNumber: d.dayNumber,
          localDate: d.localDate,
          title: d.title,
          estimatedCost: d.estimatedCostMinor > 0n ? minorToMajor(d.estimatedCostMinor) : Number(d.estimatedCost),
          activities: d.activities.map((a) => ({
            title: a.title,
            activityType: a.activityType,
            locationName: a.locationName,
            startTime: a.startTime,
            endTime: a.endTime,
            estimatedCost: a.estimatedCostMinor > 0n ? minorToMajor(a.estimatedCostMinor) : Number(a.estimatedCost),
            verificationStatus: a.verificationStatus,
          })),
        })),
        accommodations: trip.accommodations.map((h) => ({
          name: h.name,
          address: h.address,
          checkInDate: h.checkInDate,
          checkOutDate: h.checkOutDate,
        })),
        expenses: trip.expenses.map((e) => ({
          title: e.title,
          category: e.category,
          amount: e.convertedAmountMinor > 0n ? minorToMajor(e.convertedAmountMinor) : Number(e.convertedAmount),
          currency: trip.currency,
          expenseDate: e.expenseDate,
        })),
      };
      return {
        contentType: "application/json; charset=utf-8",
        filename: `tripcraft-${tripId}.json`,
        body: JSON.stringify(payload, null, 2),
      };
    }

    if (fmt === "csv") {
      const rows = [
        ["Day", "Date", "Start", "End", "Title", "Category", "Location", "Cost", "Currency", "Verification"]
          .map(escapeCsvCell)
          .join(","),
      ];
      for (const day of trip.days) {
        const dayDate = day.localDate || new Date(day.date).toISOString().slice(0, 10);
        for (const act of day.activities) {
          const cost =
            act.estimatedCostMinor > 0n ? minorToMajor(act.estimatedCostMinor) : Number(act.estimatedCost);
          rows.push(
            [
              day.dayNumber,
              dayDate,
              act.startTime || "",
              act.endTime || "",
              act.title,
              act.activityType,
              act.locationName,
              cost,
              act.currency,
              act.verificationStatus,
            ]
              .map(escapeCsvCell)
              .join(",")
          );
        }
      }
      return {
        contentType: "text/csv; charset=utf-8",
        filename: `tripcraft-${tripId}.csv`,
        body: rows.join("\n"),
      };
    }

    // ICS calendar export
    const calendar = ical({
      name: `${trip.title} — TripCraft AI`,
      prodId: "//TripCraft AI//Itinerary//EN",
      timezone: trip.timezone || "Asia/Kolkata",
    });

    for (const day of trip.days) {
      const baseDate = day.localDate ? new Date(`${day.localDate}T00:00:00Z`) : new Date(day.date);
      for (const act of day.activities) {
        const start = new Date(baseDate);
        const [sh, sm] = (act.startTime || "09:00").split(":").map(Number);
        start.setUTCHours(Number.isFinite(sh) ? sh : 9, Number.isFinite(sm) ? sm : 0, 0, 0);

        const end = new Date(start);
        end.setMinutes(end.getMinutes() + (act.durationMinutes || 60));

        calendar.createEvent({
          start,
          end,
          summary: act.title,
          description: [act.description, act.notes].filter(Boolean).join("\n"),
          location: act.locationName,
        });
      }
    }

    return {
      contentType: "text/calendar; charset=utf-8",
      filename: `tripcraft-${tripId}.ics`,
      body: calendar.toString(),
    };
  },
};
