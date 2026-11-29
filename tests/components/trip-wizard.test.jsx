import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TripWizard } from "@/components/wizard/trip-wizard";
import { useWizardStore } from "@/stores/wizard-store";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

afterEach(() => {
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
      originName: "Delhi, India",
      destinationName: "Manali, India",
      startDate: "2026-12-17",
      endDate: "2026-12-23",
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
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "/api/v1/trips",
    "/api/v1/trips/saved-trip/itinerary/generate",
    "/api/v1/trips/saved-trip/itinerary/generate",
    "/api/v1/generation-jobs/job-1",
  ]);
});
