import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { HeroTripPlanner } from "@/components/landing/hero-trip-planner";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
  }),
}));

describe("HeroTripPlanner component", () => {
  it("renders trip fields and navigates to wizard on submit", () => {
    render(<HeroTripPlanner />);

    fireEvent.change(screen.getByLabelText(/Starting location/i), {
      target: { value: "Mumbai" },
    });
    fireEvent.change(screen.getByLabelText(/Destination/i), {
      target: { value: "Manali" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Generate My Trip/i }));
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock.mock.calls[0][0]).toContain("/trips/new?");
    expect(pushMock.mock.calls[0][0]).toContain("destination=Manali");
  });
});
