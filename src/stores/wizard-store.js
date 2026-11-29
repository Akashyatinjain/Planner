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

const defaultForm = () => {
  const { startDate, endDate } = getInitialDates();
  return {
    title: "",
    originName: "",
    originLat: null,
    originLng: null,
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
    arrivalTime: "",
    departureTime: "",

    travellerType: "COUPLE",
    adultsCount: 2,
    childrenCount: 0,

    totalBudget: 30000,
    currency: "INR",
    isPerPersonBudget: false,
    travelStyle: "STANDARD",
    includesTransport: false,
    includesAccommodation: true,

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
    additionalInstructions: "",
  };
};

export const useWizardStore = create(
  persist(
    (set) => ({
      step: 1,
      form: defaultForm(),
      draftTripId: null,

      setStep: (step) => set({ step: Math.max(1, Math.min(8, step)) }),
      updateForm: (patch) =>
        set((state) => ({
          form: { ...state.form, ...patch },
        })),
      setDraftTripId: (draftTripId) => set({ draftTripId }),
      prefillFromParams: (params) =>
        set((state) => {
          const updates = {};
          if (params.origin) updates.originName = params.origin;
          if (params.destination) updates.destinationName = params.destination;
          if (params.startDate) updates.startDate = params.startDate;
          if (params.endDate) updates.endDate = params.endDate;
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
      resetWizard: () => set({ step: 1, form: defaultForm(), draftTripId: null }),
    }),
    {
      name: "tripcraft-wizard-draft",
    }
  )
);
