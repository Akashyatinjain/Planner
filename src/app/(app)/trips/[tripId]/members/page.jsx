import { redirect } from "next/navigation";

export default async function LegacyTripMembersRedirect({ params }) {
  const { tripId } = await params;
  redirect(`/trips/${tripId}/collaborators`);
}
