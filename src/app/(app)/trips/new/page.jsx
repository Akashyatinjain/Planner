import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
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

  return (
    <TripWizard
      prefillParams={prefillParams}
      userDefaults={{
        preferredCurrency: user.preferredCurrency,
        homeCity: user.homeCity,
      }}
    />
  );
}
