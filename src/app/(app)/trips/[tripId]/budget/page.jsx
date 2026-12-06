import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { BudgetDashboard } from "@/components/budget/budget-dashboard";
import { calculateDeterministicTripBudget } from "@/server/planner/budget-calculator";

export const metadata = {
  title: "Trip Budget",
};

export default async function TripBudgetPage({ params }) {
  const user = await getCurrentUser();
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      members: {
        include: { user: { select: { id: true, name: true, image: true } } },
      },
      budgetCategories: true,
      expenses: { orderBy: { expenseDate: "asc" } },
      days: { include: { activities: { orderBy: { sortOrder: "asc" } } } },
      accommodations: true,
      transportSegments: true,
    },
  });

  if (!trip) notFound();

  const currentMember = trip.members.find((m) => m.userId === user.id);
  const role = trip.ownerId === user.id ? "OWNER" : currentMember?.role || "VIEWER";
  const canEdit = role === "OWNER" || role === "EDITOR";
  const budgetSummary = trip.days.length
    ? calculateDeterministicTripBudget({
        trip,
        days: trip.days,
        accommodations: trip.accommodations,
        transportSegments: trip.transportSegments,
      })
    : null;

  return (
    <BudgetDashboard
      trip={{
        id: trip.id,
        title: trip.title,
        currency: trip.currency,
        durationDays: trip.durationDays,
        adultsCount: trip.adultsCount,
        childrenCount: trip.childrenCount,
        totalBudget: Number(trip.totalBudget),
        estimatedTotalCost: budgetSummary ? budgetSummary.estimatedTotalMinor / 100 : Number(trip.estimatedTotalCost),
      }}
      categories={trip.budgetCategories.map((c) => ({
        ...c,
        allocatedAmount: Number(c.allocatedAmount),
      }))}
      expenses={trip.expenses.map((e) => ({
        ...e,
        amount: Number(e.amount),
        convertedAmount: Number(e.convertedAmount),
        exchangeRate: Number(e.exchangeRate),
      }))}
      members={trip.members}
      budgetSummary={budgetSummary}
      canEdit={canEdit}
    />
  );
}
