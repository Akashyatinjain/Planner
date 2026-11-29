import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { MembersCollaborationClient } from "@/components/collaboration/members-collaboration-client";

export const metadata = {
  title: "Members & Collaboration",
};

export default async function TripMembersPage({ params }) {
  const user = await getCurrentUser();
  const { tripId } = await params;
  if (!user) notFound();

  const trip = await prisma.trip.findUnique({
    where: {
      id: tripId,
      ...(user.role !== "ADMIN" && {
        OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }],
      }),
    },
    include: {
      members: {
        include: { user: { select: { id: true, name: true, email: true, image: true } } },
      },
      comments: {
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { id: true, name: true, image: true } },
          activity: { select: { id: true, title: true } },
        },
      },
      votes: true,
      packingItems: { orderBy: { createdAt: "asc" } },
      sharedNotes: {
        orderBy: { updatedAt: "desc" },
        include: { updatedBy: { select: { id: true, name: true } } },
      },
      auditLogs: {
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { user: { select: { id: true, name: true } } },
      },
      activities: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, title: true, locationName: true },
      },
    },
  });

  if (!trip) notFound();

  const currentMember = trip.members.find((m) => m.userId === user.id);
  const isOwner = trip.ownerId === user.id;
  const canEdit = ["EDITOR", "OWNER"].includes(currentMember?.role);
  const role = isOwner ? "OWNER" : canEdit ? "EDITOR" : "VIEWER";
  const invitations = isOwner
    ? await prisma.tripInvitation.findMany({ where: { tripId }, orderBy: { createdAt: "desc" } })
    : [];

  return (
    <MembersCollaborationClient
      trip={{ id: trip.id, title: trip.title, ownerId: trip.ownerId }}
      initialMembers={trip.members}
      initialInvitations={invitations}
      initialComments={trip.comments}
      initialVotes={trip.votes}
      initialPacking={trip.packingItems}
      initialNotes={trip.sharedNotes}
      initialAuditLogs={trip.auditLogs}
      activities={trip.activities}
      currentUser={{ id: user.id, name: user.name, image: user.image }}
      role={role}
    />
  );
}
