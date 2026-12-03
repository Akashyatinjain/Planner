import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { cache } from "react";
import { prisma } from "./db";
import { authConfig } from "./auth.config";
import { checkRateLimit, getClientIp } from "./rate-limit";
import { hashToken } from "@/server/security/tokens";
import { demoPasswordFor } from "./demo-accounts.cjs";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  providers: [
    ...authConfig.providers,
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = String(credentials.email).trim().toLowerCase();
        const password = String(credentials.password);

        if (!email || email.length > 254 || password.length > 100) return null;
        if (process.env.NODE_ENV === "production" && demoPasswordFor(email) === password) return null;
        const ipLimit = await checkRateLimit(`credentials:ip:${getClientIp(request)}`, 50, 300);
        if (!ipLimit.allowed) return null;
        const accountLimit = await checkRateLimit(`credentials:account:${hashToken(email)}`, 15, 300);
        if (!accountLimit.allowed) return null;

        const user = await prisma.user.findUnique({
          where: { email },
        });

        if (!user || !user.passwordHash || user.isDisabled || user.deletedAt) {
          return null;
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
          return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
          preferredCurrency: user.preferredCurrency,
          sessionVersion: user.sessionVersion ?? 1,
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, trigger }) {
      const claims = await authConfig.callbacks.jwt({ token, user });
      if (trigger !== "update" || !claims.id) return claims;

      const current = await prisma.user.findUnique({
        where: { id: claims.id },
        select: {
          name: true, image: true, preferredCurrency: true, role: true,
          sessionVersion: true, isDisabled: true, deletedAt: true,
        },
      });
      if (!current || current.isDisabled || current.deletedAt ||
          current.sessionVersion !== (claims.sessionVersion ?? 1)) return null;
      return {
        ...claims,
        name: current.name,
        image: current.image,
        preferredCurrency: current.preferredCurrency,
        role: current.role,
      };
    },
    async signIn({ user, account, profile }) {
      if (account?.provider === "google" && profile?.email_verified !== true) return false;
      if (!user?.id) return true;
      const record = await prisma.user.findUnique({
        where: { id: user.id },
        select: { isDisabled: true, deletedAt: true },
      });
      if (record && (record.isDisabled || record.deletedAt)) {
        return false;
      }
      return true;
    },
  },
  events: {
    async createUser({ user }) {
      // Ensure OAuth users start with verified email timestamp and normalized UserPreference
      if (user?.id) {
        await prisma.user.update({
          where: { id: user.id },
          data: { emailVerified: new Date() },
        });
        await prisma.userPreference
          .upsert({
            where: { userId: user.id },
            update: {},
            create: { userId: user.id },
          })
          .catch(() => {});
      }
    },
  },
});

/**
 * Resolve the current user once per Server Component render request.
 */
export const getCurrentUser = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      image: true,
      bio: true,
      homeCity: true,
      role: true,
      isDisabled: true,
      deletedAt: true,
      sessionVersion: true,
      preferredCurrency: true,
      preferredLanguage: true,
      defaultBudget: true,
      travelInterests: true,
      preferredTransport: true,
      dietaryPreferences: true,
      accommodationPrefs: true,
      notificationPrefs: true,
      createdAt: true,
    },
  });
  if (!user || user.isDisabled || user.deletedAt) return null;
  if (user.sessionVersion !== session.user.sessionVersion) return null;

  const demoPassword = process.env.NODE_ENV === "production" && demoPasswordFor(user.email);
  if (demoPassword) {
    const account = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (account?.passwordHash && await bcrypt.compare(demoPassword, account.passwordHash)) return null;
  }
  return user;
});
