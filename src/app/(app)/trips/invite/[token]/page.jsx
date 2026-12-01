import { notFound } from "next/navigation";
import { InviteAcceptClient } from "@/components/collaboration/invite-accept-client";
import { collaborationRepository } from "@/server/repositories/collaboration.repository";
import { hashToken } from "@/server/security/tokens";

export const metadata = {
  title: "Trip Invitation",
};

export default async function AcceptInvitePage({ params }) {
  const { token } = await params;

  const invite = await collaborationRepository.findInvitationByTokenOrHash(token, hashToken(token));

  if (!invite) notFound();

  return (
    <div className="py-12">
      <InviteAcceptClient
        token={token}
        hashed={Boolean(invite.tokenHash)}
        tripTitle={invite.trip.title}
        inviterName={invite.invitedBy?.name || invite.invitedBy?.email || "A TripCraft user"}
        role={invite.role}
      />
    </div>
  );
}
