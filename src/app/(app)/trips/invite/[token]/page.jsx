import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { InviteAcceptClient } from "@/components/collaboration/invite-accept-client";

export const metadata = {
  title: "Trip Invitation",
};

export default async function AcceptInvitePage({ params }) {
  const { token } = await params;

  const invite = await prisma.tripInvitation.findUnique({
    where: { token },
    include: {
      trip: { select: { title: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  });

  if (!invite) notFound();

  return (
    <div className="py-12">
      <InviteAcceptClient
        token={token}
        tripTitle={invite.trip.title}
        inviterName={invite.invitedBy?.name || invite.invitedBy?.email || "A TripCraft user"}
        role={invite.role}
      />
    </div>
  );
}
