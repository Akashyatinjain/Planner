import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ExpensesWorkspace } from "@/components/expenses/expenses-workspace";

export const metadata = {
  title: "Expenses & Settlements",
};

export default async function TripExpensesPage({ params }) {
  const user = await getCurrentUser();
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      members: {
        include: { user: { select: { id: true, name: true, image: true } } },
      },
      expenses: {
        orderBy: { expenseDate: "desc" },
        include: {
          paidBy: { select: { id: true, name: true, image: true } },
          splits: { include: { user: { select: { id: true, name: true, image: true } } } },
        },
      },
      settlements: {
        orderBy: { createdAt: "desc" },
        include: {
          fromUser: { select: { id: true, name: true, image: true } },
          toUser: { select: { id: true, name: true, image: true } },
        },
      },
    },
  });

  if (!trip) notFound();

  const currentMember = trip.members.find((m) => m.userId === user.id);
  const role = trip.ownerId === user.id ? "OWNER" : currentMember?.role || "VIEWER";
  const canEdit = role === "OWNER" || role === "EDITOR";

  return (
    <ExpensesWorkspace
      trip={{
        id: trip.id,
        title: trip.title,
        currency: trip.currency,
      }}
      initialExpenses={trip.expenses.map((e) => ({
        ...e,
        amount: Number(e.amount),
        convertedAmount: Number(e.convertedAmount),
        exchangeRate: Number(e.exchangeRate),
        splits: e.splits.map((s) => ({
          ...s,
          owedAmount: Number(s.owedAmount),
          shareValue: Number(s.shareValue),
        })),
      }))}
      initialSettlements={trip.settlements.map((s) => ({
        ...s,
        amount: Number(s.amount),
      }))}
      members={trip.members}
      currentUserId={user.id}
      canEdit={canEdit}
    />
  );
}
