import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { tripService } from "@/server/services/trip.service";
import { TripWizard } from "@/components/wizard/trip-wizard";

export const metadata = {
  title: "Create New Trip",
};

export default async function NewTripPage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;

  const prefillParams = {};
  if (sp?.origin) prefillParams.origin = sp.origin;
  if (sp?.destination) prefillParams.destination = sp.destination;
  if (sp?.startDate) prefillParams.startDate = sp.startDate;
  if (sp?.endDate) prefillParams.endDate = sp.endDate;
  if (sp?.travellers) prefillParams.travellers = sp.travellers;
  if (sp?.budget) prefillParams.budget = sp.budget;
  if (sp?.days) prefillParams.days = sp.days;

  let initialDraft = null;
  if (sp?.draftTripId) {
    try {
      const res = await tripService.getTrip(sp.draftTripId, user.id);
      initialDraft = res?.trip || null;
    } catch {
      initialDraft = null;
    }
  }

  return (
    <TripWizard
      prefillParams={prefillParams}
      initialDraft={initialDraft}
      userDefaults={{
        preferredCurrency: user.preferredCurrency,
        homeCity: user.homeCity,
      }}
    />
  );
}
