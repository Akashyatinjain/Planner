import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthzError } from "@/lib/authorization";
import { NotFoundError } from "@/lib/errors";
import { tripService } from "@/server/services/trip.service";
import { TripWizard } from "@/components/wizard/trip-wizard";

export const metadata = {
  title: "Create New Trip",
};

export default async function NewTripPage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;

  const prefillParams = Object.fromEntries(
    ["origin", "destination", "startDate", "endDate", "travellers", "budget", "days"]
      .filter((key) => typeof sp?.[key] === "string")
      .map((key) => [key, sp[key]])
  );

  let initialDraft = null;
  if (typeof sp?.draftTripId === "string" && sp.draftTripId) {
    try {
      const res = await tripService.getTrip(sp.draftTripId, user.id);
      if (res?.role === "OWNER" || res?.role === "EDITOR") initialDraft = res.trip;
    } catch (error) {
      if (!(error instanceof NotFoundError) && !(error instanceof AuthzError && [403, 404].includes(error.statusCode))) {
        throw error;
      }
    }
    if (!initialDraft) notFound();
  }

  return (
    <TripWizard
      userId={user.id}
      prefillParams={prefillParams}
      initialDraft={initialDraft}
      userDefaults={{
        preferredCurrency: user.preferredCurrency,
        homeCity: user.homeCity,
      }}
    />
  );
}
