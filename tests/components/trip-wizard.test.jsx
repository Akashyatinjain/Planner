import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TripWizard } from "@/components/wizard/trip-wizard";
import { useWizardStore } from "@/stores/wizard-store";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  pushMock.mockClear();
  useWizardStore.getState().resetWizard();
});

it("retries itinerary generation on the saved trip", async () => {
  useWizardStore.setState({
    step: 8,
    form: {
      ...useWizardStore.getState().form,
      originName: "Manali",
      destinationName: "Manali",
      startDate: "2026-12-17",
      endDate: "2026-12-23",
    },
  });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { trip: { id: "saved-trip" } } }) })
    .mockResolvedValueOnce({ ok: false, json: async () => ({ error: "Saving the itinerary timed out." }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) });
  vi.stubGlobal("fetch", fetchMock);

  render(<TripWizard />);
  fireEvent.click(screen.getByRole("button", { name: "Generate AI Itinerary" }));
  expect(await screen.findByText("Saving the itinerary timed out.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Retry AI Generation" }));

  await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/trips/saved-trip/itinerary"));
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "/api/trips",
    "/api/trips/saved-trip/generate",
    "/api/trips/saved-trip/generate",
  ]);
});
