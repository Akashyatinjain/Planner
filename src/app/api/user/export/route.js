import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/authorization";
import { handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const authUser = await requireAuth();

    const [profile, trips, expensesPaid, wishlist, comments, notifications] = await Promise.all([
      prisma.user.findUnique({
        where: { id: authUser.id },
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          bio: true,
          homeCity: true,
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
      }),
      prisma.trip.findMany({
        where: {
          OR: [{ ownerId: authUser.id }, { members: { some: { userId: authUser.id } } }],
        },
        include: {
          days: { include: { activities: true } },
          budgetCategories: true,
        },
      }),
      prisma.expense.findMany({
        where: { paidById: authUser.id },
      }),
      prisma.wishlistItem.findMany({
        where: { userId: authUser.id },
        include: { destination: { select: { name: true, slug: true, country: true } } },
      }),
      prisma.comment.findMany({
        where: { userId: authUser.id },
      }),
      prisma.notification.findMany({
        where: { userId: authUser.id },
      }),
    ]);

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      service: "TripCraft AI",
      profile,
      trips,
      expensesPaid,
      wishlist,
      comments,
      notifications,
    };

    return new NextResponse(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="tripcraft-personal-data.json"',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
