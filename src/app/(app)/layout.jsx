import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function ProtectedAppLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  let unreadCount = 0;
  let recentNotifications = [];
  try {
    const [count, notifications] = await Promise.all([
      prisma.notification.count({
        where: { userId: user.id, isRead: false },
      }),
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);
    unreadCount = count;
    recentNotifications = notifications;
  } catch {
    // Graceful fallback if DB queries temporarily fail
  }

  return (
    <AppShell
      user={{
        ...user,
        defaultBudget: user.defaultBudget ? Number(user.defaultBudget) : null,
      }}
      unreadNotifications={unreadCount}
      recentNotifications={recentNotifications}
    >
      {children}
    </AppShell>
  );
}
