"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

const getInitialDates = () => {
  const start = new Date();
  start.setDate(start.getDate() + 14);
  const end = new Date(start);
  end.setDate(start.getDate() + 4);
  return {
    startDate: start.toISOString().split("T")[0],
    endDate: end.toISOString().split("T")[0],
  };
};

const defaultAllocation = () => ({
  accommodationPct: 35,
  foodPct: 20,
  transportPct: 20,
  activitiesPct: 15,
  shoppingPct: 5,
  emergencyPct: 5,
});

const defaultMealPrefs = () => ({
  breakfast: "INCLUDED_OR_LOCAL",
  lunch: "LOCAL_QUICK",
  snacks: "CAFE_OR_STREET",
  dinner: "LOCAL_SITDOWN",
  includeRestBreak: true,
});

const defaultForm = () => {
  const { startDate, endDate } = getInitialDates();
  return {
    title: "",
    originName: "",
    originLocationType: "HOME",
    originLat: null,
    originLng: null,
    returnLocationName: "",
    returnLat: null,
    returnLng: null,
    destinationName: "",
    destinationCountry: "",
    destinationCity: "",
    destinationLat: null,
    destinationLng: null,
    additionalDestinations: [],
    isRoundTrip: true,

    startDate,
    endDate,
    flexibleDates: false,
    originDepartureTime: "",
    arrivalDate: "",
    arrivalTime: "",
    departureTime: "",
    requiredReturnDate: "",
    requiredReturnTime: "",

    travellerType: "COUPLE",
    adultsCount: 2,
    childrenCount: 0,

    totalBudget: 30000,
    currency: "INR",
    isPerPersonBudget: false,
    travelStyle: "STANDARD",
    includesTransport: false,
    includesAccommodation: true,
    allocationPrefs: defaultAllocation(),

    interests: ["Nature", "Local food", "Culture"],
    transportModes: ["PUBLIC_TRANSPORT", "WALKING"],
    accommodationPrefs: ["STANDARD_HOTEL"],

    pace: "BALANCED",
    accessibilityNeeds: "",
    dietaryPrefs: [],
    mustVisit: [],
    placesToAvoid: [],
    maxDailyTravelMinutes: 120,
    preferredWakeTime: "08:00",
    preferredEndTime: "21:30",
    preferredSleepTime: "22:30",
    unavailableSlots: [],
    mealPrefs: defaultMealPrefs(),
    existingReservations: [],
    additionalInstructions: "",
  };
};

export const useWizardStore = create(
  persist(
    (set) => ({
      step: 1,
      ownerId: null,
      form: defaultForm(),
      bindOwner: (ownerId) =>
        set((state) => state.ownerId === ownerId
          ? state
          : { ownerId, form: defaultForm(), step: 1, draftTripId: null, draftVersion: 1 }),
      draftTripId: null,
      draftVersion: 1,

      setStep: (step) => set({ step: Math.max(1, Math.min(5, step)) }),
      updateForm: (patch) =>
        set((state) => ({
          form: { ...state.form, ...patch },
        })),
      setDraftMeta: (draftTripId, draftVersion = 1) => set({ draftTripId, draftVersion }),
      loadServerDraft: (trip) =>
        set(() => {
          if (!trip) return {};
          return {
            draftTripId: trip.id,
            draftVersion: trip.version || 1,
            step: 1,
            form: {
              ...defaultForm(),
              title: trip.title || "",
              originName: trip.originName || "",
              originLocationType: trip.originLocationType || "HOME",
              originLat: trip.originLat ?? null,
              originLng: trip.originLng ?? null,
              returnLocationName: trip.returnLocationName || "",
              returnLat: trip.returnLat ?? null,
              returnLng: trip.returnLng ?? null,
              destinationName: trip.destinationName || "",
              destinationCountry: trip.destinationCountry || "",
              destinationCity: trip.destinationCity || "",
              destinationLat: trip.destinationLat ?? null,
              destinationLng: trip.destinationLng ?? null,
              additionalDestinations: Array.isArray(trip.additionalDestinations)
                ? trip.additionalDestinations
                : [],
              isRoundTrip: trip.isRoundTrip ?? true,
              startDate: trip.localStartDate || String(trip.startDate).slice(0, 10),
              endDate: trip.localEndDate || String(trip.endDate).slice(0, 10),
              flexibleDates: trip.flexibleDates ?? false,
              originDepartureTime: trip.originDepartureTime || "",
              arrivalDate: trip.arrivalDate || "",
              arrivalTime: trip.arrivalTime || "",
              departureTime: trip.departureTime || "",
              requiredReturnDate: trip.requiredReturnDate
                ? String(trip.requiredReturnDate).slice(0, 10)
                : "",
              requiredReturnTime: trip.requiredReturnTime || "",
              travellerType: trip.travellerType || "COUPLE",
              adultsCount: trip.adultsCount ?? 1,
              childrenCount: trip.childrenCount ?? 0,
              totalBudget: Number(trip.totalBudget ?? 30000) /
                (trip.isPerPersonBudget ? Math.max(1, (trip.adultsCount ?? 1) + (trip.childrenCount ?? 0)) : 1),
              currency: trip.currency || "INR",
              isPerPersonBudget: trip.isPerPersonBudget ?? false,
              travelStyle: trip.travelStyle || "STANDARD",
              includesTransport: trip.includesTransport ?? false,
              includesAccommodation: trip.includesAccommodation ?? true,
              allocationPrefs:
                trip.allocationPrefs && Object.keys(trip.allocationPrefs).length > 0
                  ? { ...defaultAllocation(), ...trip.allocationPrefs }
                  : defaultAllocation(),
              interests: trip.interests || [],
              transportModes: trip.transportModes || [],
              accommodationPrefs: trip.accommodationPrefs || [],
              pace: trip.pace || "BALANCED",
              accessibilityNeeds: trip.accessibilityNeeds || "",
              dietaryPrefs: trip.dietaryPrefs || [],
              mustVisit: trip.mustVisit || [],
              placesToAvoid: trip.placesToAvoid || [],
              maxDailyTravelMinutes: trip.maxDailyTravelMinutes ?? 120,
              preferredWakeTime: trip.preferredWakeTime || "08:00",
              preferredEndTime: trip.preferredEndTime || /Preferred day end time: (\d{2}:\d{2})\.$/.exec(trip.additionalInstructions || "")?.[1] || "21:30",
              preferredSleepTime: trip.preferredSleepTime || "22:30",
              unavailableSlots: Array.isArray(trip.unavailableSlots) ? trip.unavailableSlots : [],
              mealPrefs:
                trip.mealPrefs && typeof trip.mealPrefs === "object" && Object.keys(trip.mealPrefs).length > 0
                  ? { ...defaultMealPrefs(), ...trip.mealPrefs }
                  : defaultMealPrefs(),
              existingReservations: (trip.reservations || []).map((r) => ({
                id: r.id,
                entityType: r.entityType || "ACCOMMODATION",
                title: r.title,
                referenceUrl: r.referenceUrl || null,
                provider: r.provider || "",
                confirmationCode: r.confirmationCode || "",
                date: r.detailsJson?.date || "",
                time: r.detailsJson?.time || "",
                address: r.detailsJson?.address || "",
                notes: r.detailsJson?.notes || "",
              })),
              additionalInstructions: (trip.additionalInstructions || "").replace(/\s*Preferred day end time: \d{2}:\d{2}\.$/, ""),
            },
          };
        }),
      prefillFromParams: (params) =>
        set((state) => {
          const updates = {};
          if (params.origin) updates.originName = params.origin;
          if (params.destination) updates.destinationName = params.destination;
          if (params.startDate) updates.startDate = params.startDate;
          if (params.endDate) updates.endDate = params.endDate;
          if (params.days && !params.endDate) {
            const daysInt = Math.max(2, Math.min(Number(params.days) || 3, 21));
            const baseStart = params.startDate ? new Date(params.startDate) : new Date(state.form.startDate || Date.now() + 14 * 86400000);
            if (!Number.isNaN(baseStart.getTime())) {
              const computedEnd = new Date(baseStart);
              computedEnd.setDate(computedEnd.getDate() + (daysInt - 1));
              updates.startDate = baseStart.toISOString().slice(0, 10);
              updates.endDate = computedEnd.toISOString().slice(0, 10);
            }
          }
          if (params.travellers) {
            const count = Math.max(1, Number(params.travellers) || 1);
            updates.adultsCount = count;
            updates.travellerType = count === 1 ? "SOLO" : count === 2 ? "COUPLE" : "FRIENDS";
          }
          if (params.budget) {
            updates.totalBudget = Math.max(1000, Number(params.budget) || 30000);
          }
          return { form: { ...state.form, ...updates } };
        }),
      resetWizard: () =>
        set({ step: 1, form: defaultForm(), draftTripId: null, draftVersion: 1 }),
    }),
    {
      name: "tripcraft-wizard-draft",
    }
  )
);
