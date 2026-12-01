import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { InviteAcceptClient } from "@/components/collaboration/invite-accept-client";

const push = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("keeps an invite open and allows acceptance to be retried after a connection error", async () => {
  const fetchMock = vi.fn()
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, data: { tripId: "shared-trip" } }))
    );
  vi.stubGlobal("fetch", fetchMock);
  render(<InviteAcceptClient token="test" tripTitle="Udaipur" inviterName="Owner" role="EDITOR" />);

  const accept = screen.getByRole("button", { name: "Accept Invite" });
  fireEvent.click(accept);
  expect(await screen.findByRole("alert")).toHaveTextContent("Check your connection");
  expect(accept).toBeEnabled();
  expect(push).not.toHaveBeenCalled();

  fireEvent.click(accept);
  await waitFor(() => expect(push).toHaveBeenCalledWith("/trips/shared-trip/itinerary"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
