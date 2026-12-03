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

  const status = invite.expiresAt <= new Date() && invite.status === "PENDING" ? "EXPIRED" : invite.status;
  if (status !== "PENDING") {
    return (
      <section className="mx-auto my-12 max-w-md rounded-xl border border-border bg-card p-6 text-center">
        <h1 className="font-display text-2xl">Trip invitation unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This invitation is {status.toLowerCase()}. Ask the trip owner for a new link if you need access.
        </p>
      </section>
    );
  }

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
