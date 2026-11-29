import { prisma } from "@/lib/db";
import { AdminUsersClient } from "@/components/admin/admin-users-client";

export const metadata = {
  title: "Admin — Users",
};

export default async function AdminUsersPage() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isDisabled: true,
      createdAt: true,
      _count: { select: { ownedTrips: true } },
    },
  });

  return <AdminUsersClient initialUsers={users} />;
}
