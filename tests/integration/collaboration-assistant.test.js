import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { mockTx, mockPrisma } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    tripMember: { upsert: vi.fn() },
    tripInvitation: { update: vi.fn() },
    trip: {
      update: vi.fn(),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    message: {
      create: vi.fn(),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    conversation: { update: vi.fn() },
    budget: { updateMany: vi.fn() },
    shareLink: { create: vi.fn(), updateMany: vi.fn() },
  };
  return {
    mockTx: tx,
    mockPrisma: {
      $transaction: vi.fn(async (cb) => (typeof cb === "function" ? cb(tx) : Promise.all(cb))),
      tripInvitation: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
      trip: { findUnique: vi.fn(), update: vi.fn() },
      activity: { findMany: vi.fn(async () => []) },
      expense: { findMany: vi.fn(async () => []) },
      sharedNote: { updateMany: vi.fn(async () => ({ count: 0 })) },
      conversation: {
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(),
        create: vi.fn(async ({ data }) => ({ id: "conv1", ...data })),
      },
      message: { findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/authorization", () => ({
  requireTripAccess: vi.fn(async () => ({
    user: { id: "u1", name: "Tester", email: "tester@example.com" },
    role: "EDITOR",
    trip: {
      id: "t1",
      title: "Manali Escape",
      ownerId: "u1",
      currency: "INR",
      version: 3,
      destinationName: "Manali, India",
      destinationLat: 32.2432,
      destinationLng: 77.1892,
      timezone: "Asia/Kolkata",
      startDate: new Date("2026-07-10"),
      endDate: new Date("2026-07-13"),
      totalBudget: 25000,
    },
  })),
}));
vi.mock("@/lib/audit", () => ({
  recordAuditLog: vi.fn(async () => null),
  createNotification: vi.fn(async () => null),
}));
vi.mock("@/lib/realtime", () => ({ publishTripEvent: vi.fn(async () => null) }));
vi.mock("@/lib/email", () => ({ sendTripInvitationEmail: vi.fn(async () => null) }));
vi.mock("@/lib/ai/provider", () => ({
  generateStructuredJson: vi.fn(async () => ({ ok: false })),
}));

import { requireTripAccess } from "@/lib/authorization";
import { sendTripInvitationEmail } from "@/lib/email";
import { collaborationService } from "@/server/services/collaboration.service";
import { assistantService } from "@/server/services/assistant.service";
import { shareExportService } from "@/server/services/share-export.service";

describe("Integration: Collaboration, Assistant Proposals & Share/Export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("hashes invitation tokens and blocks mismatched user emails on accept", async () => {
    vi.stubEnv("APP_URL", "https://tripcraftwithakash.vercel.app");
    mockPrisma.tripInvitation.create.mockResolvedValue({
      id: "inv1",
      tripId: "t1",
      email: "friend@example.com",
      role: "EDITOR",
      expiresAt: new Date(Date.now() + 86_400_000),
    });

    const created = await collaborationService.createInvitation(
      "t1",
      "u1",
      { email: "Friend@Example.com", role: "EDITOR" },
      "http://localhost:3000"
    );

    const createData = mockPrisma.tripInvitation.create.mock.calls[0][0].data;
    expect(createData.tokenHash).toHaveLength(64);
    expect(new URL(created.inviteUrl).origin).toBe("https://tripcraftwithakash.vercel.app");
    expect(new URL(created.inviteUrl).pathname).toMatch(/^\/trips\/invite\//);
    expect(sendTripInvitationEmail).toHaveBeenCalledWith({
      to: "friend@example.com",
      inviterName: "Tester",
      tripTitle: "Manali Escape",
      role: "EDITOR",
      inviteUrl: created.inviteUrl,
    });
    expect(created.inviteUrl).not.toContain(createData.tokenHash);

    mockPrisma.tripInvitation.findFirst.mockResolvedValue({
      id: "inv1",
      tripId: "t1",
      email: "friend@example.com",
      status: "PENDING",
      role: "EDITOR",
      invitedById: "u1",
      expiresAt: new Date(Date.now() + 86_400_000),
      trip: { title: "Manali Escape" },
    });

    await expect(
      collaborationService.respondToInvitation("rawtoken", {
        id: "u2",
        email: "wrong@example.com",
      })
    ).rejects.toThrow("different email address");
  });

  it("blocks assistant proposal creation for VIEWER role and prevents stale proposal apply", async () => {
    requireTripAccess.mockResolvedValueOnce({
      user: { id: "u2" },
      role: "VIEWER",
      trip: { id: "t1", version: 3, currency: "INR", totalBudget: 25000 },
    });

    mockPrisma.trip.findUnique.mockResolvedValue({
      id: "t1",
      title: "Manali Escape",
      version: 3,
      destinationName: "Manali",
      destinationLat: 32.24,
      destinationLng: 77.18,
      timezone: "Asia/Kolkata",
      currency: "INR",
      totalBudget: 25000,
      estimatedTotalCost: 8000,
      pace: "BALANCED",
      interests: [],
      accommodations: [],
      days: [],
    });

    let seq = 0;
    mockTx.message.create.mockImplementation(async ({ data }) => ({
      id: `m${++seq}`,
      conversationId: "conv1",
      createdAt: new Date(),
      ...data,
    }));

    const viewerReply = await assistantService.chat({
      user: { id: "u2" },
      rawInput: { tripId: "t1", message: "Reduce my budget by 2000" },
    });

    expect(viewerReply.assistantMessage.proposalJson).toBeNull();
    expect(viewerReply.assistantMessage.proposalStatus).toBeNull();

    // Stale expectedTripVersion must fail cleanly with ConflictError
    mockPrisma.message.findFirst.mockResolvedValue({
      id: "m_stale",
      proposalStatus: "PENDING",
      expectedTripVersion: 1,
      proposalJson: {
        type: "UPDATE_BUDGET",
        summary: "Set budget",
        payload: { totalBudget: 20000 },
      },
      conversation: { tripId: "t1", userId: "u1" },
    });

    await expect(
      assistantService.applyProposal({
        user: { id: "u1" },
        messageId: "m_stale",
        rawInput: { decision: "CONFIRM" },
      })
    ).rejects.toThrow("modified after this proposal");
  });

  it("hashes ShareLink tokens and exports safe CSV and destination-local calendar times", async () => {
    const shareRes = await shareExportService.createOrUpdateShareLink(
      "t1",
      "u1",
      { enabled: true, label: "Family Link" },
      "https://tripcraft.example"
    );

    expect(shareRes.shareEnabled).toBe(true);
    expect(shareRes.shareUrl).toContain("/share/");
    const linkData = mockTx.shareLink.create.mock.calls[0][0].data;
    expect(linkData.tokenHash).toHaveLength(64);
    expect(linkData.tokenPrefix).toBe(shareRes.shareToken.slice(0, 8));

    mockPrisma.trip.findUnique.mockResolvedValue({
      id: "t1",
      title: "Manali Escape",
      originName: "Delhi",
      destinationName: "Manali",
      timezone: "Asia/Kolkata",
      startDate: new Date("2026-07-10"),
      endDate: new Date("2026-07-11"),
      durationDays: 2,
      currency: "INR",
      totalBudget: 20000,
      totalBudgetMinor: 2000000n,
      estimatedTotalCost: 1500,
      estimatedTotalMinor: 150000n,
      accommodations: [],
      transportSegments: [],
      expenses: [],
      days: [
        {
          dayNumber: 1,
          localDate: "2026-07-10",
          date: new Date("2026-07-10"),
          estimatedCost: 1500,
          estimatedCostMinor: 150000n,
          activities: [
            {
              title: "=cmd|' /C calc'!A0",
              activityType: "SIGHTSEEING",
              locationName: "Solang Valley",
              startTime: "10:00",
              endTime: "12:00",
              estimatedCost: 1500,
              estimatedCostMinor: 150000n,
              currency: "INR",
              verificationStatus: "VERIFIED",
            },
          ],
        },
      ],
    });

    const csv = await shareExportService.exportTrip("t1", "csv");
    expect(csv.body).toContain("\"'=cmd|' /C calc'!A0\"");

    const calendar = await shareExportService.exportTrip("t1", "ics");
    expect(calendar.body).toContain("DTSTART:20260710T043000Z");
  });
});
