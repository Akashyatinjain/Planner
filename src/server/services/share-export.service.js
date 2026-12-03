import ical from "ical-generator";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";
import { BadRequestError, NotFoundError } from "@/lib/errors";
import { recordAuditLog } from "@/lib/audit";
import { generateSecureToken, hashToken } from "@/server/security/tokens";
import { getAppOrigin } from "@/lib/app-url";
import { lockTripWrites, minorToMajor } from "@/server/repositories/base";
import { escapeCsvCell } from "@/lib/csv";
import { formatMinutesToTime, parseTimeToMinutes } from "@/server/planner/time-scheduler";

const shareOptionsSchema = z.object({
  enabled: z.boolean().default(true),
  rotate: z.boolean().default(false),
  label: z.string().trim().max(80).optional(),
  expiresInDays: z.coerce.number().int().min(1).max(365).default(30),
});

function localActivityStart(date, minutes, timezone) {
  const wallTime = date + "T" + formatMinutesToTime(minutes) + ":00";
  const nominal = new Date(wallTime + "Z");
  const formatter = new Intl.DateTimeFormat("en", { timeZone: timezone, timeZoneName: "longOffset" });
  const localOffset = (instant) => formatter.formatToParts(instant)
    .find(({ type }) => type === "timeZoneName")?.value.slice(3) || "+00:00";
  const first = new Date(wallTime + localOffset(nominal));
  const second = new Date(wallTime + localOffset(first));
  return localOffset(first) === localOffset(second) ? second : first;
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
    const { enabled, rotate, label, expiresInDays } = shareOptionsSchema.parse(rawInput ?? {});

    if (!enabled) {
      await this.revokeShareLink(tripId, userId);
      return { shareEnabled: false, shareUrl: null, shareToken: null };
    }

    const { rawToken, tokenHash } = generateSecureToken(32);
    const expiresAt = new Date(Date.now() + expiresInDays * 86_400_000);

    await prisma.$transaction(async (tx) => {
      await lockTripWrites(tx, tripId);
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

    const shareUrl = new URL(`/share/${rawToken}`, getAppOrigin(originUrl)).href;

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
    await prisma.$transaction(async (tx) => {
      await lockTripWrites(tx, tripId);
      const updated = await tx.shareLink.updateMany({
        where: { tripId, ...(linkId ? { id: linkId } : { isRevoked: false }) },
        data: { isRevoked: true },
      });
      if (linkId && !updated.count) throw new NotFoundError("Share link not found.");

      const remaining = linkId ? await tx.shareLink.count({
        where: { tripId, isRevoked: false, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      }) : 0;
      if (!remaining) {
        await tx.trip.update({
          where: { id: tripId },
          data: { shareEnabled: false, shareToken: null },
        });
      }
    });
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
        body: rows.join("\r\n"),
      };
    }

    // ICS calendar export
    const calendar = ical({
      name: `${trip.title} — TripCraft AI`,
      prodId: "//TripCraft AI//Itinerary//EN",
    });

    for (const day of trip.days) {
      const date = day.localDate || day.date.toISOString().slice(0, 10);
      const timezone = day.timezone || trip.timezone || "Asia/Kolkata";
      for (const act of day.activities) {
        const startMinute = parseTimeToMinutes(act.startTime);
        if (startMinute === null) continue;
        const start = localActivityStart(date, startMinute, timezone);
        const end = new Date(start.getTime() + (act.durationMinutes || 60) * 60_000);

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
