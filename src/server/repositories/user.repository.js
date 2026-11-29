import { prisma } from "@/lib/db";
import { majorToMinor, normalizeBigInt, normalizeDecimal } from "./base";

const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  image: true,
  bio: true,
  homeCity: true,
  role: true,
  isDisabled: true,
  sessionVersion: true,
  emailVerified: true,
  preferredCurrency: true,
  preferredLanguage: true,
  defaultBudget: true,
  travelInterests: true,
  preferredTransport: true,
  dietaryPreferences: true,
  accommodationPrefs: true,
  notificationPrefs: true,
  createdAt: true,
  updatedAt: true,
  preference: true,
};

function mapUserDto(user) {
  if (!user) return null;
  const pref = user.preference;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    bio: user.bio,
    homeCity: pref?.homeCity ?? user.homeCity,
    role: user.role,
    isDisabled: user.isDisabled,
    sessionVersion: user.sessionVersion,
    emailVerified: user.emailVerified,
    preferredCurrency: pref?.preferredCurrency ?? user.preferredCurrency,
    preferredLanguage: pref?.preferredLanguage ?? user.preferredLanguage,
    defaultBudget:
      pref?.defaultBudgetMinor != null
        ? Number(pref.defaultBudgetMinor) / 100
        : user.defaultBudget != null
          ? normalizeDecimal(user.defaultBudget)
          : null,
    defaultBudgetMinor:
      pref?.defaultBudgetMinor != null
        ? normalizeBigInt(pref.defaultBudgetMinor)
        : user.defaultBudget != null
          ? majorToMinor(user.defaultBudget)
          : null,
    travelInterests: pref?.travelInterests?.length ? pref.travelInterests : user.travelInterests,
    preferredTransport: pref?.preferredTransport?.length
      ? pref.preferredTransport
      : user.preferredTransport,
    dietaryPreferences: pref?.dietaryPreferences?.length
      ? pref.dietaryPreferences
      : user.dietaryPreferences,
    accommodationPrefs: pref?.accommodationPrefs?.length
      ? pref.accommodationPrefs
      : user.accommodationPrefs,
    notificationPrefs: pref?.notificationPrefs ?? user.notificationPrefs,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export const userRepository = {
  async findById(id) {
    const user = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: USER_PUBLIC_SELECT,
    });
    return mapUserDto(user);
  },

  async findByEmail(email) {
    return prisma.user.findUnique({
      where: { email: String(email).toLowerCase().trim() },
      include: { preference: true },
    });
  },

  async updateProfileAndPreferences(userId, allowedFields) {
    const updated = await prisma.$transaction(async (tx) => {
      const userData = {};
      if ("name" in allowedFields) userData.name = allowedFields.name;
      if ("bio" in allowedFields) userData.bio = allowedFields.bio;
      if ("image" in allowedFields) userData.image = allowedFields.image;
      if ("homeCity" in allowedFields) userData.homeCity = allowedFields.homeCity;
      if ("preferredCurrency" in allowedFields)
        userData.preferredCurrency = allowedFields.preferredCurrency;
      if ("preferredLanguage" in allowedFields)
        userData.preferredLanguage = allowedFields.preferredLanguage;
      if ("defaultBudget" in allowedFields) userData.defaultBudget = allowedFields.defaultBudget;
      if ("travelInterests" in allowedFields)
        userData.travelInterests = allowedFields.travelInterests;
      if ("preferredTransport" in allowedFields)
        userData.preferredTransport = allowedFields.preferredTransport;
      if ("dietaryPreferences" in allowedFields)
        userData.dietaryPreferences = allowedFields.dietaryPreferences;
      if ("accommodationPrefs" in allowedFields)
        userData.accommodationPrefs = allowedFields.accommodationPrefs;
      if ("notificationPrefs" in allowedFields)
        userData.notificationPrefs = allowedFields.notificationPrefs;

      const u = await tx.user.update({
        where: { id: userId },
        data: userData,
        select: USER_PUBLIC_SELECT,
      });

      const prefUpdate = {
        ...(allowedFields.preferredCurrency !== undefined && {
          preferredCurrency: allowedFields.preferredCurrency,
        }),
        ...(allowedFields.preferredLanguage !== undefined && {
          preferredLanguage: allowedFields.preferredLanguage,
        }),
        ...(allowedFields.homeCity !== undefined && { homeCity: allowedFields.homeCity }),
        ...(allowedFields.defaultBudget !== undefined && {
          defaultBudgetMinor:
            allowedFields.defaultBudget === null
              ? null
              : BigInt(majorToMinor(allowedFields.defaultBudget)),
        }),
        ...(allowedFields.travelInterests !== undefined && {
          travelInterests: allowedFields.travelInterests,
        }),
        ...(allowedFields.preferredTransport !== undefined && {
          preferredTransport: allowedFields.preferredTransport,
        }),
        ...(allowedFields.dietaryPreferences !== undefined && {
          dietaryPreferences: allowedFields.dietaryPreferences,
        }),
        ...(allowedFields.accommodationPrefs !== undefined && {
          accommodationPrefs: allowedFields.accommodationPrefs,
        }),
        ...(allowedFields.notificationPrefs !== undefined && {
          notificationPrefs: allowedFields.notificationPrefs,
        }),
      };

      const pref = await tx.userPreference.upsert({
        where: { userId },
        update: prefUpdate,
        create: {
          userId,
          preferredCurrency: u.preferredCurrency,
          preferredLanguage: u.preferredLanguage,
          homeCity: u.homeCity,
          defaultBudgetMinor:
            u.defaultBudget != null ? BigInt(majorToMinor(u.defaultBudget)) : null,
          travelInterests: u.travelInterests,
          preferredTransport: u.preferredTransport,
          dietaryPreferences: u.dietaryPreferences,
          accommodationPrefs: u.accommodationPrefs,
          notificationPrefs: u.notificationPrefs ?? undefined,
        },
      });

      return { ...u, preference: pref };
    });

    return mapUserDto(updated);
  },

  async bumpSessionVersion(userId, tx = prisma) {
    return tx.user.update({
      where: { id: userId },
      data: { sessionVersion: { increment: 1 } },
      select: { id: true, sessionVersion: true },
    });
  },
};
