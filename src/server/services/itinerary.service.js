import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { MAX_ITINERARY_DAYS } from "@/lib/constants";
import { requireTripAccess } from "@/lib/authorization";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/errors";
import { getTripTimingError, isJourneyBlock } from "@/lib/trip-timing";
import { recordAuditLog } from "@/lib/audit";
import { publishTripEvent } from "@/lib/realtime";
import { roundMoney } from "@/lib/money";
import { resolveTimeSlot } from "@/lib/ai/schemas";
import { mutateItinerary, recalculateTripCosts } from "@/lib/itinerary-helpers";
import { itineraryRepository, mapActivityDto } from "@/server/repositories/itinerary.repository";
import { jobRepository } from "@/server/repositories/job.repository";
import { majorToMinor } from "@/server/repositories/base";
import { enqueueItineraryGeneration } from "@/server/jobs/generation.queue";
import { isTimelineStop, optimizeClusterRoute } from "@/server/planner/route-optimizer";
import {
  formatMinutesToTime,
  parseTimeToMinutes,
  resolveTimeSlotFromMinute,
} from "@/server/planner/time-scheduler";
import { calculateDeterministicTripBudget } from "@/server/planner/budget-calculator";
import { validateGeneratedItinerary } from "@/server/planner/itinerary-validator";
import {
  activityCreateSchema,
  activityReorderSchema,
  activityUpdateSchema,
  itineraryDelaySchema,
  itineraryGenerateSchema,
  itineraryOptimizeSchema,
  itineraryPatchSchema,
  itineraryRestoreSchema,
} from "@/schemas/itinerary.schema";

export const itineraryService = {
  async getItinerary(tripId, _userId) {
    const { role, trip } = await requireTripAccess(tripId, "VIEWER");
    const full = await itineraryRepository.findFullItinerary(tripId);
    const budgetSummary = full.days.length ? calculateDeterministicTripBudget({
      trip, days: full.days, accommodations: full.accommodations, transportSegments: full.transportSegments,
    }) : null;
    const validation = validateGeneratedItinerary({
      trip,
      days: full.days,
      candidates: [],
      budgetSummary,
    });
    return {
      role,
      tripVersion: trip.version,
      ...full,
      budgetSummary,
      validation,
    };
  },

  async startGeneration(
    tripId,
    userId,
    {
      dayNumber = null,
      originDepartureTime = undefined,
      arrivalDate = undefined,
      arrivalTime = undefined,
      departureTime = undefined,
      requiredReturnDate = undefined,
      requiredReturnTime = undefined,
      idempotencyKey = null,
    } = {}
  ) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    if (trip.durationDays > MAX_ITINERARY_DAYS) {
      throw new BadRequestError(`The planner supports up to ${MAX_ITINERARY_DAYS} days. Shorten the trip dates before generating.`);
    }
    if (dayNumber !== null && (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > trip.durationDays)) {
      throw new BadRequestError("Choose a day within the trip dates.");
    }

    const timingChanges = Object.fromEntries(
      Object.entries({ originDepartureTime, arrivalDate, arrivalTime, departureTime, requiredReturnDate, requiredReturnTime })
        .filter(([field, value]) => value !== undefined && (trip[field] ?? null) !== value)
    );
    if (Object.keys(timingChanges).length) {
      if (dayNumber !== null) throw new BadRequestError("Generate the full itinerary after changing trip times.");
      const issue = getTripTimingError({
        ...trip,
        ...timingChanges,
        startDate: trip.localStartDate || trip.startDate.toISOString().slice(0, 10),
        endDate: trip.localEndDate || trip.endDate.toISOString().slice(0, 10),
      });
      if (issue) throw new BadRequestError(issue.message);
    }

    return enqueueItineraryGeneration({
      tripId,
      userId,
      targetDayNumber: dayNumber,
      idempotencyKey,
      timingUpdate: Object.keys(timingChanges).length ? { timingChanges, tripVersion: trip.version } : undefined,
    });
  },

  async regenerateDay(tripId, dayId, userId, { idempotencyKey = null } = {}) {
    await requireTripAccess(tripId, "EDITOR");
    const day = await prisma.itineraryDay.findFirst({
      where: { id: dayId, tripId },
      select: { id: true, dayNumber: true },
    });
    if (!day) throw new NotFoundError("Itinerary day not found.");

    return enqueueItineraryGeneration({
      tripId,
      userId,
      targetDayNumber: day.dayNumber,
      idempotencyKey,
    });
  },

  async getJob(jobId) {
    const job = await jobRepository.findById(jobId);
    if (!job) throw new NotFoundError("Generation job not found.");
    await requireTripAccess(job.tripId, "VIEWER");
    return job;
  },

  async cancelJob(jobId, userId) {
    const job = await jobRepository.findById(jobId);
    if (!job) throw new NotFoundError("Generation job not found.");
    await requireTripAccess(job.tripId, "EDITOR");
    if (["COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) {
      return job;
    }
    const updated = await jobRepository.updateStage(jobId, "CANCELLED", {
      errorMessage: "Cancelled by user.",
    });
    await recordAuditLog({
      tripId: job.tripId,
      userId,
      action: "GENERATION_JOB_CANCELLED",
      entityType: "GENERATION_JOB",
      entityId: jobId,
    });
    return updated;
  },

  async retryJob(jobId, userId, { idempotencyKey = null } = {}) {
    const job = await jobRepository.findById(jobId);
    if (!job) throw new NotFoundError("Generation job not found.");
    await requireTripAccess(job.tripId, "EDITOR");
    if (!["FAILED", "CANCELLED"].includes(job.status)) {
      throw new ConflictError("Only failed or cancelled generation jobs can be retried.");
    }
    return enqueueItineraryGeneration({
      tripId: job.tripId,
      userId,
      targetDayNumber: job.targetDayNumber ?? null,
      idempotencyKey,
    });
  },

  async patchMetadata(tripId, userId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const parsed = itineraryPatchSchema.parse(rawInput);

    const updated = await prisma.$transaction(async (tx) => {
      await itineraryRepository.claimTripVersionTx(
        tx,
        tripId,
        parsed.expectedVersion ?? trip.version
      );
      if (parsed.summary !== undefined || parsed.warnings !== undefined || parsed.assumptions !== undefined) {
        await tx.trip.update({
          where: { id: tripId },
          data: {
            ...(parsed.summary !== undefined ? { summary: parsed.summary } : {}),
            ...(parsed.warnings !== undefined ? { warnings: parsed.warnings } : {}),
            ...(parsed.assumptions !== undefined ? { assumptions: parsed.assumptions } : {}),
          },
        });
      }
      return tx.itinerary.upsert({
        where: { tripId },
        update: {
          ...(parsed.summary !== undefined ? { summary: parsed.summary } : {}),
          ...(parsed.warnings !== undefined ? { warnings: parsed.warnings } : {}),
          ...(parsed.assumptions !== undefined ? { assumptions: parsed.assumptions } : {}),
        },
        create: {
          tripId,
          summary: parsed.summary || null,
          warnings: parsed.warnings || [],
          assumptions: parsed.assumptions || [],
        },
      });
    });

    await publishTripEvent(tripId, "itinerary.updated", { actorId: userId });
    return updated;
  },

  async validateTrip(tripId, _userId) {
    const { trip } = await requireTripAccess(tripId, "VIEWER");
    const days = await prisma.itineraryDay.findMany({
      where: { tripId },
      orderBy: { dayNumber: "asc" },
      include: { activities: { orderBy: { sortOrder: "asc" } } },
    });
    const budgetSummary = calculateDeterministicTripBudget({ trip, days });
    const validation = validateGeneratedItinerary({
      trip,
      days,
      candidates: [],
      budgetSummary,
    });
    return { validation, budgetSummary };
  },

  async optimizeDay(tripId, userId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const parsed = itineraryOptimizeSchema.parse(rawInput);

    const day = await prisma.itineraryDay.findFirst({
      where: { id: parsed.dayId, tripId },
      include: { activities: { orderBy: { sortOrder: "asc" } } },
    });
    if (!day) throw new NotFoundError("Itinerary day not found.");

    const routeStops = day.activities.filter(isTimelineStop).map((activity) =>
      activity.isCompleted ? { ...activity, isLocked: true } : activity
    );
    const optResult = await optimizeClusterRoute(routeStops, {
      deferPolyline: true,
      transportModes: [parsed.mode],
      userId,
      tripId,
    });

    // Re-compute monotonic schedule times cleanly after route reordering when unlocked
    const window = trip.aiMetadata?.timingWindows?.[day.dayNumber];
    const airportTransfer = trip.transportModes?.includes("FLIGHT");
    const arrivalDay = trip.arrivalDate || trip.localStartDate || trip.startDate?.toISOString().slice(0, 10);
    const dayDate = day.localDate || day.date?.toISOString().slice(0, 10);
    const arrivalFloorMin = window?.startMinute ?? (
      (arrivalDay && dayDate ? arrivalDay === dayDate : day.dayNumber === 1) && trip.arrivalTime
        ? (parseTimeToMinutes(trip.arrivalTime) ?? 0) + (airportTransfer ? 90 : 45)
        : 0);
    const departureCeilingMin = window?.endMinute ?? (
      day.dayNumber === trip.durationDays && trip.departureTime
        ? (parseTimeToMinutes(trip.departureTime) ?? 23 * 60 + 30) - (airportTransfer ? 150 : 60)
        : 23 * 60 + 30);
    let cursorMin = Math.max(
      parseTimeToMinutes(trip.preferredWakeTime) ?? 8 * 60 + 30,
      arrivalFloorMin
    );
    const moving = optResult.orderedStops.filter((activity) => !activity.isLocked);
    let previousStop = null;
    const rescheduled = day.activities.map((original, idx) => {
      const fixed = original.isLocked || original.isCompleted || !isTimelineStop(original);
      const act = fixed ? original : moving.shift();
      const physical = isTimelineStop(act);
      const transfer = physical ? optResult.travelBetween(previousStop, act) : {};
      if (physical) previousStop = act;
      if (fixed) {
        const end = act.endMinute ?? parseTimeToMinutes(act.endTime);
        if (end != null) cursorMin = Math.max(cursorMin, end + (isJourneyBlock(act) ? 0 : 10));
        return { ...act, ...transfer, sortOrder: idx };
      }
      const startMin = Math.max(cursorMin + transfer.travelTimeFromPrevMin, act.startMinute ?? 0);
      const dur = act.durationMinutes || 60;
      const endMin = startMin + dur;
      if (endMin > departureCeilingMin) throw new BadRequestError("This route order cannot fit before the end of your travel window.");
      cursorMin = endMin + 10;
      return {
        ...act,
        ...transfer,
        sortOrder: idx,
        startMinute: startMin,
        endMinute: endMin,
        startTime: formatMinutesToTime(startMin),
        endTime: formatMinutesToTime(endMin),
        timeSlot: resolveTimeSlotFromMinute(startMin),
      };
    });

    const validation = validateGeneratedItinerary({
      trip,
      days: [{ ...day, activities: rescheduled }],
    });
    if (!validation.valid) throw new BadRequestError(validation.violations[0].message);

    const finalRoute = await optResult.summarizeTimeline(rescheduled);
    if (parsed.commit) {
      await prisma.$transaction(async (tx) => {
        await itineraryRepository.claimTripVersionTx(
          tx,
          tripId,
          parsed.expectedVersion ?? trip.version
        );

        for (const act of rescheduled) {
          await tx.activity.update({
            where: { id: act.id },
            data: {
              sortOrder: act.sortOrder,
              startTime: act.startTime,
              endTime: act.endTime,
              startMinute: act.startMinute ?? null,
              endMinute: act.endMinute ?? null,
              timeSlot: act.timeSlot,
              distanceFromPrevKm: act.distanceFromPrevKm ?? null,
              travelTimeFromPrevMin: act.travelTimeFromPrevMin ?? null,
              transportationMode: act.transportationMode || parsed.mode,
              version: { increment: 1 },
            },
          });
        }

        await tx.routeSegment.deleteMany({ where: { tripId, dayId: day.id } });
        if (finalRoute.segments.length > 0) {
          await tx.routeSegment.createMany({
            data: finalRoute.segments.map((seg) => ({
              tripId,
              dayId: day.id,
              fromActivityId: seg.fromTempKey || null,
              toActivityId: seg.toTempKey || null,
              sortOrder: seg.sortOrder,
              mode: seg.mode,
              distanceMeters: seg.distanceMeters,
              durationSeconds: seg.durationSeconds,
              bufferSeconds: seg.bufferSeconds,
              sourceProvider: seg.sourceProvider,
              verificationStatus: seg.verificationStatus,
              isApproximate: seg.isApproximate,
            })),
          });
        }

        await tx.itineraryDay.update({
          where: { id: day.id },
          data: {
            routeDistanceKm: finalRoute.totalDistanceKm,
            routeDurationMin: finalRoute.totalDurationMin,
            estimatedTravelTimeMin: finalRoute.totalDurationMin,
            routePolyline: finalRoute.polyline || Prisma.DbNull,
            isOptimized: optResult.changed,
          },
        });
        await recalculateTripCosts(tripId, tx);
      });

      await recordAuditLog({
        tripId,
        userId,
        action: "ITINERARY_ROUTE_OPTIMIZED",
        entityType: "ItineraryDay",
        entityId: day.id,
        details: {
          mode: parsed.mode,
          originalDistanceKm: optResult.originalDistanceKm,
          optimizedDistanceKm: finalRoute.totalDistanceKm,
        },
      });
      await publishTripEvent(tripId, "itinerary.updated", { actorId: userId });
    }

    return {
      ...optResult,
      ...finalRoute,
      orderedActivities: rescheduled.map((a) => ({
        ...a,
        estimatedCost: Number(a.estimatedCost || 0),
      })),
    };
  },

  async listVersions(tripId) {
    await requireTripAccess(tripId, "VIEWER");
    return prisma.itineraryVersion.findMany({
      where: { tripId },
      orderBy: { versionNumber: "desc" },
      include: {
        createdBy: { select: { id: true, name: true, image: true } },
      },
    });
  },

  async restoreVersion(tripId, userId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const parsed = itineraryRestoreSchema.parse(rawInput);

    const version = await prisma.itineraryVersion.findFirst({
      where: { id: parsed.versionId, tripId },
    });
    if (!version) throw new NotFoundError("Itinerary version snapshot not found.");

    const daysSnapshot = Array.isArray(version.snapshot)
      ? version.snapshot
      : Array.isArray(version.snapshot?.days)
        ? version.snapshot.days
        : [];

    if (daysSnapshot.length === 0) {
      throw new BadRequestError("Snapshot does not contain valid itinerary days.");
    }

    await prisma.$transaction(async (tx) => {
      await itineraryRepository.claimTripVersionTx(tx, tripId, trip.version);
      await itineraryRepository.createVersionSnapshotTx(tx, {
        tripId,
        label: `Before restoring Version #${version.versionNumber}`,
        createdById: userId,
      });

      await tx.routeSegment.deleteMany({ where: { tripId } });
      await tx.activity.deleteMany({ where: { tripId } });
      await tx.itineraryDay.deleteMany({ where: { tripId } });

      for (const day of daysSnapshot) {
        const createdDay = await tx.itineraryDay.create({
          data: {
            tripId,
            dayNumber: day.dayNumber,
            date: new Date(day.date),
            localDate: day.localDate || String(day.date).slice(0, 10),
            timezone: day.timezone || trip.timezone,
            title: day.title,
            description: day.description || null,
            estimatedCost: day.estimatedCost || 0,
            estimatedTravelTimeMin: day.estimatedTravelTimeMin || 0,
            routeDistanceKm: day.routeDistanceKm || 0,
            routeDurationMin: day.routeDurationMin || 0,
            routePolyline: day.routePolyline || Prisma.DbNull,
            isOptimized: Boolean(day.isOptimized),
            weatherSnapshot: day.weatherSnapshot || undefined,
          },
        });

        const acts = Array.isArray(day.activities) ? day.activities : [];
        if (acts.length > 0) {
          await tx.activity.createMany({
            data: acts.map((a, idx) => {
              const cost = Number(a.estimatedCost || 0);
              return {
                dayId: createdDay.id,
                tripId,
                placeReferenceId: a.placeReferenceId || null,
                title: a.title,
                description: a.description || null,
                activityType: a.activityType || "SIGHTSEEING",
                placeId: a.placeId || null,
                locationName: a.locationName || trip.destinationName,
                address: a.address || null,
                latitude: a.latitude ?? null,
                longitude: a.longitude ?? null,
                localDate: a.localDate || createdDay.localDate,
                startTime: a.startTime || null,
                endTime: a.endTime || null,
                startMinute: a.startMinute ?? parseTimeToMinutes(a.startTime),
                endMinute: a.endMinute ?? parseTimeToMinutes(a.endTime),
                durationMinutes: a.durationMinutes || 60,
                estimatedCost: roundMoney(cost),
                estimatedCostMinor: BigInt(majorToMinor(cost)),
                currency: trip.currency,
                costBasis: a.costBasis || null,
                transportationMode: a.transportationMode || null,
                distanceFromPrevKm: a.distanceFromPrevKm ?? null,
                travelTimeFromPrevMin: a.travelTimeFromPrevMin ?? null,
                openingHours: a.openingHours || null,
                openingHoursStatus: a.openingHoursStatus || "UNVERIFIED",
                bookingUrl: a.bookingUrl || null,
                sourceReferences: a.sourceReferences || [],
                verificationStatus: a.verificationStatus || "ESTIMATED",
                notes: a.notes || null,
                isLocked: Boolean(a.isLocked),
                isCompleted: Boolean(a.isCompleted),
                sortOrder: a.sortOrder ?? idx,
                timeSlot: a.timeSlot || resolveTimeSlot(a.startTime),
              };
            }),
          });
        }
      }

      await recalculateTripCosts(tripId, tx);
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "ITINERARY_VERSION_RESTORED",
      entityType: "ItineraryVersion",
      entityId: version.id,
      details: { versionNumber: version.versionNumber },
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: userId });

    return { restoredVersion: version.versionNumber };
  },

  async createActivity(tripId, userId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const parsed = activityCreateSchema.parse(rawInput);

    const day = await prisma.itineraryDay.findFirst({
      where: { id: parsed.dayId, tripId },
      include: { activities: { select: { sortOrder: true } } },
    });
    if (!day) throw new NotFoundError("Itinerary day not found.");

    const nextOrder = Math.max(-1, ...day.activities.map((a) => a.sortOrder)) + 1;
    const startMinute = parseTimeToMinutes(parsed.startTime);
    const endMinute = parseTimeToMinutes(parsed.endTime);

    const activity = await mutateItinerary(tripId, (tx) =>
      tx.activity.create({
        data: {
          dayId: parsed.dayId,
          tripId,
          placeReferenceId: parsed.placeReferenceId || null,
          placeId: parsed.placeId || null,
          title: parsed.title,
          description: parsed.description || null,
          activityType: parsed.activityType,
          locationName: parsed.locationName,
          address: parsed.address || null,
          latitude: parsed.latitude ?? null,
          longitude: parsed.longitude ?? null,
          localDate: day.localDate || day.date.toISOString().slice(0, 10),
          startTime: parsed.startTime,
          endTime: parsed.endTime,
          startMinute,
          endMinute,
          durationMinutes: parsed.durationMinutes,
          estimatedCost: roundMoney(parsed.estimatedCost),
          estimatedCostMinor: BigInt(majorToMinor(parsed.estimatedCost)),
          currency: trip.currency,
          transportationMode: parsed.transportationMode,
          openingHours: parsed.openingHours || null,
          bookingUrl: parsed.bookingUrl || null,
          notes: parsed.notes || null,
          isLocked: parsed.isLocked,
          verificationStatus: parsed.placeReferenceId ? "VERIFIED" : "UNVERIFIED",
          sortOrder: nextOrder,
          timeSlot: resolveTimeSlot(parsed.startTime),
        },
      })
    );

    await recordAuditLog({
      tripId,
      userId,
      action: "ACTIVITY_CREATED",
      entityType: "Activity",
      entityId: activity.id,
      details: { title: activity.title },
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: userId });

    return mapActivityDto(activity);
  },

  async updateActivity(tripId, activityId, userId, rawInput) {
    await requireTripAccess(tripId, "EDITOR");
    const parsed = activityUpdateSchema.parse(rawInput);

    const existing = await prisma.activity.findFirst({ where: { id: activityId, tripId } });
    if (!existing) throw new NotFoundError("Activity not found.");

    const updated = await mutateItinerary(tripId, async (tx) => {
      const claim = await tx.activity.updateMany({
        where: {
          id: activityId,
          tripId,
          ...(parsed.expectedVersion !== undefined ? { version: parsed.expectedVersion } : {}),
        },
        data: {
          ...(parsed.title !== undefined ? { title: parsed.title } : {}),
          ...(parsed.description !== undefined ? { description: parsed.description } : {}),
          ...(parsed.locationName !== undefined ? { locationName: parsed.locationName } : {}),
          ...(parsed.startTime !== undefined
            ? {
                startTime: parsed.startTime,
                startMinute: parseTimeToMinutes(parsed.startTime),
                timeSlot: resolveTimeSlot(parsed.startTime),
              }
            : {}),
          ...(parsed.endTime !== undefined
            ? { endTime: parsed.endTime, endMinute: parseTimeToMinutes(parsed.endTime) }
            : {}),
          ...(parsed.durationMinutes !== undefined ? { durationMinutes: parsed.durationMinutes } : {}),
          ...(parsed.estimatedCost !== undefined
            ? {
                estimatedCost: roundMoney(parsed.estimatedCost),
                estimatedCostMinor: BigInt(majorToMinor(parsed.estimatedCost)),
              }
            : {}),
          ...(parsed.transportationMode !== undefined
            ? { transportationMode: parsed.transportationMode }
            : {}),
          ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          ...(parsed.isCompleted !== undefined
            ? {
                isCompleted: parsed.isCompleted,
                completedAt: parsed.isCompleted ? new Date() : null,
              }
            : {}),
          ...(parsed.isLocked !== undefined ? { isLocked: parsed.isLocked } : {}),
          ...(parsed.delayMinutes !== undefined ? { delayMinutes: parsed.delayMinutes } : {}),
          ...(parsed.actualStartTime !== undefined ? { actualStartTime: parsed.actualStartTime } : {}),
          ...(parsed.actualEndTime !== undefined ? { actualEndTime: parsed.actualEndTime } : {}),
          ...(parsed.bookingUrl !== undefined ? { bookingUrl: parsed.bookingUrl } : {}),
          version: { increment: 1 },
        },
      });
      if (claim.count === 0) {
        throw new ConflictError("Activity was modified concurrently. Refresh and try again.");
      }
      return tx.activity.findUnique({ where: { id: activityId } });
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "ACTIVITY_UPDATED",
      entityType: "Activity",
      entityId: activityId,
      details: { updatedFields: Object.keys(parsed) },
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: userId });

    return mapActivityDto(updated);
  },

  async deleteActivity(tripId, activityId, userId) {
    await requireTripAccess(tripId, "EDITOR");
    const existing = await prisma.activity.findFirst({ where: { id: activityId, tripId } });
    if (!existing) throw new NotFoundError("Activity not found.");

    await mutateItinerary(tripId, (tx) =>
      tx.activity.delete({ where: { id: activityId, tripId } })
    );

    await recordAuditLog({
      tripId,
      userId,
      action: "ACTIVITY_DELETED",
      entityType: "Activity",
      entityId: activityId,
      details: { title: existing.title },
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: userId });

    return { deleted: true, id: activityId };
  },

  async reorderActivities(tripId, userId, rawInput) {
    await requireTripAccess(tripId, "EDITOR");
    const parsed = activityReorderSchema.parse(rawInput);

    await mutateItinerary(tripId, async (tx) => {
      const targetId = parsed.targetDayId || parsed.dayId;
      const targetDay = await tx.itineraryDay.findFirst({
        where: { id: targetId, tripId },
        select: { date: true, localDate: true, activities: { where: { tripId }, select: { id: true } } },
      });
      if (!targetDay) throw new NotFoundError("Itinerary day not found.");

      const ids = new Set(targetDay.activities.map(({ id }) => id));
      if (parsed.activityId && targetId !== parsed.dayId) {
        const moving = await tx.activity.findFirst({
          where: { id: parsed.activityId, tripId, dayId: parsed.dayId },
          select: { id: true },
        });
        if (!moving) throw new NotFoundError("Activity not found on the source day.");
        ids.add(moving.id);
      }
      if (ids.size !== parsed.orderedActivityIds.length || parsed.orderedActivityIds.some((id) => !ids.delete(id))) {
        throw new ConflictError("The activities on this day have changed. Refresh and try again.");
      }

      for (const [sortOrder, id] of parsed.orderedActivityIds.entries()) {
        await tx.activity.update({
          where: { id, tripId },
          data: {
            dayId: targetId,
            localDate: targetDay.localDate || targetDay.date.toISOString().slice(0, 10),
            sortOrder,
            version: { increment: 1 },
          },
        });
      }
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "ACTIVITIES_REORDERED",
      entityType: "ItineraryDay",
      entityId: parsed.targetDayId || parsed.dayId,
      details: { count: parsed.orderedActivityIds.length },
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: userId });

    return { reordered: true };
  },

  async shiftDayScheduleTx(tx, { tripId, dayId, fromActivityId = null, delayMinutes, trip }) {
    const day = await tx.itineraryDay.findFirst({
      where: { id: dayId, tripId },
      include: { activities: { orderBy: { sortOrder: "asc" } } },
    });
    if (!day) throw new NotFoundError("Itinerary day not found.");

    const startIdx = fromActivityId
      ? Math.max(0, day.activities.findIndex((a) => a.id === fromActivityId))
      : 0;
    const shifted = [];
    const proposed = day.activities.map((activity) => ({ ...activity }));

    for (let i = startIdx; i < day.activities.length; i++) {
      const act = day.activities[i];
      if (act.isCompleted || act.isLocked) continue;
      const curStart = act.startMinute ?? parseTimeToMinutes(act.startTime) ?? 9 * 60;
      const curEnd = act.endMinute ?? parseTimeToMinutes(act.endTime) ?? curStart + (act.durationMinutes || 60);
      const dur = Math.max(15, curEnd - curStart);
      const nextStart = Math.max(0, Math.min(23 * 60 + 30 - dur, curStart + delayMinutes));
      const nextEnd = Math.min(23 * 60 + 50, nextStart + dur);
      const nextStartStr = formatMinutesToTime(nextStart);
      const nextEndStr = formatMinutesToTime(nextEnd);

      const data = {
        startMinute: nextStart,
        endMinute: nextEnd,
        startTime: nextStartStr,
        endTime: nextEndStr,
        timeSlot: resolveTimeSlotFromMinute(nextStart),
        delayMinutes: (act.delayMinutes || 0) + delayMinutes,
      };
      Object.assign(proposed[i], data);
      shifted.push({ id: act.id, title: act.title, data });
    }
    const tripPlan = trip || day.trip;
    if (tripPlan) {
      const validation = validateGeneratedItinerary({ trip: tripPlan, days: [{ ...day, activities: proposed }] });
      if (!validation.valid) throw new BadRequestError(validation.violations[0].message);
    }
    for (const { id, data } of shifted) {
      await tx.activity.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    }

    return {
      dayNumber: day.dayNumber,
      shiftedCount: shifted.length,
      shifted: shifted.map(({ id, title, data }) => ({ id, title, startTime: data.startTime, endTime: data.endTime })),
    };
  },

  async reportDelay(tripId, userId, rawInput) {
    const { trip } = await requireTripAccess(tripId, "EDITOR");
    const parsed = itineraryDelaySchema.parse(rawInput);

    const outcome = await prisma.$transaction(async (tx) => {
      await itineraryRepository.claimTripVersionTx(
        tx,
        tripId,
        parsed.expectedVersion ?? trip.version
      );
      return this.shiftDayScheduleTx(tx, {
        tripId,
        dayId: parsed.dayId,
        fromActivityId: parsed.fromActivityId || null,
        delayMinutes: parsed.delayMinutes,
        trip,
      });
    });

    await recordAuditLog({
      tripId,
      userId,
      action: "ITINERARY_DELAY_SHIFTED",
      entityType: "ItineraryDay",
      entityId: parsed.dayId,
      details: {
        delayMinutes: parsed.delayMinutes,
        shiftedCount: outcome.shiftedCount,
        reason: parsed.reason || null,
      },
    });
    await publishTripEvent(tripId, "itinerary.updated", { actorId: userId });

    return outcome;
  },
};
