import { describe, expect, it, vi } from "vitest";
import TripCollaboratorsPage from "@/app/(app)/trips/[tripId]/collaborators/page";
import { prisma } from "@/lib/db";
import { getTripInviteUrl } from "@/lib/app-url";
import { getAuthCallbackPath, withAuthCallback } from "@/lib/auth-callback";

vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => ({ id: "owner" }),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    trip: { findFirst: vi.fn() },
    tripInvitation: { findMany: vi.fn() },
  },
}));
vi.mock("@/components/collaboration/members-collaboration-client", () => ({
  MembersCollaborationClient: () => null,
}));

describe("Trip invitation redirects", () => {
  it("builds public invitation links using the configured app origin", () => {
    vi.stubEnv("APP_URL", "https://tripcraftwithakash.vercel.app/");
    try {
      expect(getTripInviteUrl("test+token", "http://localhost:3000")).toBe(
        "https://tripcraftwithakash.vercel.app/trips/invite/test%2Btoken"
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("restores the copyable link for a saved invitation when the collaborators page reloads", async () => {
    vi.stubEnv("APP_URL", "https://tripcraftwithakash.vercel.app");
    const invitation = {
      id: "invite",
      token: "saved-token",
      tokenHash: null,
      status: "PENDING",
    };
    prisma.trip.findFirst.mockResolvedValue({ id: "trip", ownerId: "owner", members: [] });
    prisma.tripInvitation.findMany.mockImplementation(async ({ select }) => [
      Object.fromEntries(Object.entries(invitation).filter(([field]) => select[field])),
    ]);

    try {
      const page = await TripCollaboratorsPage({ params: Promise.resolve({ tripId: "trip" }) });
      expect(page.props.initialInvitations).toEqual([
        {
          id: "invite",
          status: "PENDING",
          inviteUrl: "https://tripcraftwithakash.vercel.app/trips/invite/saved-token",
        },
      ]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("preserves the invitation through registration and verification", () => {
    const invitePath = "/trips/invite/test-token";
    const registerUrl = new URL(withAuthCallback("/register", invitePath), "https://example.test");
    const callback = getAuthCallbackPath(registerUrl.searchParams.get("callbackUrl"));
    const verifyUrl = new URL(
      withAuthCallback("/verify-email?token=verification-token", callback),
      registerUrl
    );

    expect(verifyUrl.searchParams.get("token")).toBe("verification-token");
    expect(getAuthCallbackPath(verifyUrl.searchParams.get("callbackUrl"))).toBe(invitePath);
  });
});
