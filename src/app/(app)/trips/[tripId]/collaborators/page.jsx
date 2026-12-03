import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getTripInviteUrl } from "@/lib/app-url";
import { MembersCollaborationClient } from "@/components/collaboration/members-collaboration-client";

export const metadata = {
  title: "Collaborators & Notes",
};

export default async function TripCollaboratorsPage({ params }) {
  const user = await getCurrentUser();
  const { tripId } = await params;
  if (!user) notFound();

  const trip = await prisma.trip.findFirst({
    where: {
      id: tripId,
      OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }],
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
    ? await prisma.tripInvitation.findMany({
        where: { tripId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          expiresAt: true,
          createdAt: true,
          token: true,
          tokenHash: true,
        },
      })
    : [];

  return (
    <MembersCollaborationClient
      trip={{ id: trip.id, title: trip.title, ownerId: trip.ownerId }}
      initialMembers={trip.members}
      initialInvitations={invitations.map(({ token, tokenHash, ...invitation }) => ({
        ...invitation,
        inviteUrl: tokenHash ? null : getTripInviteUrl(token),
      }))}
      initialComments={trip.comments}
      initialVotes={trip.votes}
      initialPacking={trip.packingItems}
      initialNotes={trip.sharedNotes}
      initialAuditLogs={trip.auditLogs}
      activities={trip.activities}
      realtimeEnabled={Boolean(process.env.ABLY_API_KEY)}
      currentUser={{ id: user.id, name: user.name, image: user.image }}
      role={role}
    />
  );
}
