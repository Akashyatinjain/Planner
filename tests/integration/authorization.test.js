import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    trip: {
      findUnique: vi.fn(),
    },
    tripMember: {
      count: vi.fn(),
    },
  },
}));

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireTripAccess } from "@/lib/authorization";

describe("Integration: Authorization & Private Trip Isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies global ADMIN access to private trips unless explicitly added as a member", async () => {
    getCurrentUser.mockResolvedValue({
      id: "admin-1",
      role: "ADMIN",
      email: "admin@tripcraft.ai",
    });

    prisma.trip.findUnique.mockResolvedValue({
      id: "trip-private-1",
      ownerId: "user-owner",
      members: [],
    });

    await expect(requireTripAccess("trip-private-1", "VIEWER")).rejects.toThrow(
      /do not have permission/i
    );
  });

  it("permits OWNER and explicit EDITOR/VIEWER roles according to hierarchy", async () => {
    getCurrentUser.mockResolvedValue({
      id: "editor-1",
      role: "USER",
      email: "editor@tripcraft.ai",
    });

    prisma.trip.findUnique.mockResolvedValue({
      id: "trip-1",
      ownerId: "user-owner",
      members: [{ role: "EDITOR" }],
    });

    const viewerOk = await requireTripAccess("trip-1", "VIEWER");
    expect(viewerOk.role).toBe("EDITOR");

    await expect(requireTripAccess("trip-1", "OWNER")).rejects.toThrow(
      /do not have permission/i
    );
  });
});
