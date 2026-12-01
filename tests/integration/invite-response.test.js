import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/invitations/[token]/respond/route";
import { prisma } from "@/lib/db";

vi.mock("@/lib/authorization", () => ({
  requireAuth: async () => ({ id: "guest", email: "guest@example.com" }),
}));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: {
    tripInvitation: { findFirst: vi.fn() },
    $transaction: vi.fn(),
  },
}));

describe("Legacy trip invitation response", () => {
  it("accepts an existing share link and saves the guest's role", async () => {
    prisma.tripInvitation.findFirst.mockResolvedValue({
      id: "invite",
      tripId: "trip",
      email: null,
      status: "PENDING",
      role: "EDITOR",
      expiresAt: new Date(Date.now() + 60_000),
      trip: { ownerId: "owner" },
    });
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const upsert = vi.fn();
    prisma.$transaction.mockImplementation((transaction) =>
      transaction({
        tripInvitation: { updateMany },
        tripMember: { upsert },
      })
    );

    const request = new Request("https://example.test/api/invitations/share-token/respond", {
      method: "POST",
      body: JSON.stringify({ action: "ACCEPT" }),
    });
    const response = await POST(request, { params: Promise.resolve({ token: "share-token" }) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      data: { status: "ACCEPTED", tripId: "trip" },
    });
    expect(prisma.tripInvitation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { token: "share-token", tokenHash: null } })
    );
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: "PENDING" } })
    );
    expect(upsert).toHaveBeenCalledWith({
      where: { tripId_userId: { tripId: "trip", userId: "guest" } },
      update: {},
      create: { tripId: "trip", userId: "guest", role: "EDITOR" },
    });
  });
});
