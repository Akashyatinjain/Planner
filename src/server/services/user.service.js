import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { BadRequestError, ValidationError } from "@/lib/errors";
import { recordAuditLog } from "@/lib/audit";
import { userRepository } from "@/server/repositories/user.repository";
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from "@/schemas/user.schema";

export const userService = {
  async getMe(userId) {
    return userRepository.findById(userId);
  },

  async updateMe(userId, rawInput) {
    const parsed = updateProfileSchema.parse(rawInput);
    const updated = await userRepository.updateProfileAndPreferences(userId, parsed);

    await recordAuditLog({
      userId,
      action: "USER_PROFILE_UPDATED",
      entityType: "USER",
      entityId: userId,
      details: { updatedFields: Object.keys(parsed) },
    });

    return updated;
  },

  async changePassword(userId, rawInput) {
    const input = changePasswordSchema.parse(rawInput);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });

    if (!user?.passwordHash) {
      throw new BadRequestError("Password change is unavailable for social-only accounts.");
    }

    const valid = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!valid) {
      throw new ValidationError("Current password is incorrect.", [
        { field: "currentPassword", message: "Incorrect password" },
      ]);
    }

    const newHash = await bcrypt.hash(input.newPassword, 12);
    const bumped = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          passwordHash: newHash,
          sessionVersion: { increment: 1 },
        },
      });
      return tx.user.findUnique({
        where: { id: userId },
        select: { sessionVersion: true },
      });
    });

    await recordAuditLog({
      userId,
      action: "USER_PASSWORD_CHANGED",
      entityType: "USER",
      entityId: userId,
    });

    return { changed: true, sessionVersion: bumped.sessionVersion };
  },

  async exportPersonalData(userId) {
    const [profile, trips, savedPlaces, expenses, auditLogs] = await Promise.all([
      userRepository.findById(userId),
      prisma.trip.findMany({
        where: { ownerId: userId },
        include: {
          destinations: true,
          days: { include: { activities: true } },
          budgetCategories: true,
        },
      }),
      prisma.savedPlace.findMany({ where: { userId } }),
      prisma.expense.findMany({ where: { createdById: userId } }),
      prisma.auditLog.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    await recordAuditLog({
      userId,
      action: "USER_DATA_EXPORTED",
      entityType: "USER",
      entityId: userId,
    });

    const stripBigInt = (val) =>
      JSON.parse(
        JSON.stringify(val, (_key, item) => (typeof item === "bigint" ? Number(item) : item))
      );

    return stripBigInt({
      exportedAt: new Date().toISOString(),
      user: profile,
      ownedTripsCount: trips.length,
      trips,
      savedPlaces,
      expensesCreated: expenses,
      recentAuditActivity: auditLogs,
    });
  },

  async deleteAccount(userId, rawInput) {
    const input = deleteAccountSchema.parse(rawInput);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, passwordHash: true },
    });

    if (!user || user.email.toLowerCase() !== input.confirmEmail.toLowerCase()) {
      throw new ValidationError("Confirmation email does not match your account email.");
    }

    if (user.passwordHash) {
      if (!input.currentPassword) {
        throw new ValidationError("Current password is required to delete your account.");
      }
      const valid = await bcrypt.compare(input.currentPassword, user.passwordHash);
      if (!valid) {
        throw new ValidationError("Current password is incorrect.");
      }
    }

    await prisma.$transaction(async (tx) => {
      await recordAuditLog({
        userId,
        action: "USER_ACCOUNT_DELETED",
        entityType: "USER",
        entityId: userId,
      });

      await tx.session.deleteMany({ where: { userId } });
      await tx.savedPlace.deleteMany({ where: { userId } });
      await tx.wishlistItem.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });

      await tx.user.update({
        where: { id: userId },
        data: {
          name: "Deleted User",
          email: `deleted_${userId}@anonymized.tripcraft.local`,
          passwordHash: null,
          image: null,
          bio: null,
          homeCity: null,
          isDisabled: true,
          deletedAt: new Date(),
          sessionVersion: { increment: 1 },
        },
      });
    });

    return { deleted: true };
  },
};
