import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TripWizard } from "@/components/wizard/trip-wizard";
import { useWizardStore } from "@/stores/wizard-store";
import { tripCreateSchema } from "@/schemas/trip.schema";
import { TRAVEL_INTERESTS } from "@/lib/constants";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  pushMock.mockClear();
  useWizardStore.getState().resetWizard();
});

it("enqueues 202 itinerary generation job, polls progress, and retries safely on failure", async () => {
  useWizardStore.setState({
    step: 5,
    draftTripId: null,
    draftVersion: 1,
    form: {
      ...useWizardStore.getState().form,
      title: "",
      originName: "Ahmedabad",
      destinationName: "Ahmedabad",
      startDate: "2026-12-15",
      endDate: "2026-12-19",
      interests: TRAVEL_INTERESTS,
    },
  });

  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      headers: new Headers(),
      json: async () => ({ success: true, data: { trip: { id: "saved-trip", version: 1 } } }),
    })
    .mockResolvedValueOnce({
      ok: false,
      status: 503,
      headers: new Headers(),
      json: async () => ({
        success: false,
        error: { code: "QUEUE_BUSY", message: "Generation worker temporarily busy." },
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 202,
      headers: new Headers(),
      json: async () => ({
        success: true,
        data: { job: { id: "job-1", status: "QUEUED", currentStage: "QUEUED", progressPct: 5 } },
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        success: true,
        data: { job: { id: "job-1", status: "COMPLETED", currentStage: "COMPLETED", progressPct: 100 } },
      }),
    });
  vi.stubGlobal("fetch", fetchMock);

  render(<TripWizard />);
  fireEvent.click(screen.getByRole("button", { name: "Generate AI Itinerary" }));
  expect(await screen.findByText("Generation worker temporarily busy.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Retry AI Generation" }));

  await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/trips/saved-trip/itinerary"));
  const submittedTrip = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(tripCreateSchema.parse(submittedTrip)).toMatchObject({
    originName: "Ahmedabad",
    destinationName: "Ahmedabad",
    interests: TRAVEL_INTERESTS,
    status: "PLANNING",
  });
  expect(submittedTrip).not.toHaveProperty("title");
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "/api/v1/trips",
    "/api/v1/trips/saved-trip/itinerary/generate",
    "/api/v1/trips/saved-trip/itinerary/generate",
    "/api/v1/generation-jobs/job-1",
  ]);
});

it("lets user set destination arrival and leaving times right before preparing the itinerary", async () => {
  useWizardStore.setState({
    step: 5,
    draftTripId: null,
    draftVersion: 1,
    form: {
      ...useWizardStore.getState().form,
      title: "Timing Test Trip",
      originName: "Mumbai",
      destinationName: "Jaipur",
      startDate: "2026-12-20",
      endDate: "2026-12-23",
      interests: TRAVEL_INTERESTS,
    },
  });

  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      headers: new Headers(),
      json: async () => ({ success: true, data: { trip: { id: "timed-trip", version: 1 } } }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 202,
      headers: new Headers(),
      json: async () => ({
        success: true,
        data: { job: { id: "job-timed", status: "COMPLETED", currentStage: "COMPLETED", progressPct: 100 } },
      }),
    });
  vi.stubGlobal("fetch", fetchMock);

  render(<TripWizard />);
  fireEvent.change(screen.getByLabelText(/^Arrival date$/i), {
    target: { value: "2026-12-21" },
  });
  fireEvent.change(screen.getByLabelText(/^Arrival time$/i), {
    target: { value: "11:15" },
  });
  fireEvent.change(screen.getByLabelText(/^Departure time$/i), {
    target: { value: "19:30" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Generate AI Itinerary" }));

  await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/trips/timed-trip/itinerary"));
  const submittedTrip = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(submittedTrip.arrivalDate).toBe("2026-12-21");
  expect(submittedTrip.arrivalTime).toBe("11:15");
  expect(submittedTrip.departureTime).toBe("19:30");
});
