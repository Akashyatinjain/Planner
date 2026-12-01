import { describe, it, expect, vi, beforeEach } from "vitest";
import { INDIAN_DESTINATIONS_100 } from "../../prisma/data/indian-destinations";

const mockFindMany = vi.fn();
const mockFindUnique = vi.fn();
const mockUserFindUnique = vi.fn();
const mockWishlistFindMany = vi.fn();
const mockWishlistFindFirst = vi.fn();
const mockWishlistDelete = vi.fn();
const mockAuth = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    destination: {
      findMany: (...args) => mockFindMany(...args),
      findUnique: (...args) => mockFindUnique(...args),
    },
    user: {
      findUnique: (...args) => mockUserFindUnique(...args),
    },
    wishlistItem: {
      findMany: (...args) => mockWishlistFindMany(...args),
      findFirst: (...args) => mockWishlistFindFirst(...args),
      delete: (...args) => mockWishlistDelete(...args),
    },
  },
}));

import { GET as getDestinations } from "@/app/api/destinations/route";
import { GET as getRecommended } from "@/app/api/destinations/recommended/route";
import { GET as getNearby } from "@/app/api/destinations/[slug]/nearby/route";
import { DELETE as deleteWishlistById } from "@/app/api/wishlist/[id]/route";

const WITH_IDS = INDIAN_DESTINATIONS_100.map((d, idx) => ({
  ...d,
  id: `dest-${idx + 1}`,
}));

describe("Integration: Destinations Catalog, Recommendations, Nearby & Wishlist APIs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue(null);
    mockFindMany.mockResolvedValue(WITH_IDS);
    mockFindUnique.mockImplementation(async ({ where }) =>
      WITH_IDS.find((d) => d.slug === where?.slug) || null
    );
  });

  it("paginates India-100 destinations cleanly at 12 per page and filters by region & budget", async () => {
    const res1 = await getDestinations(
      new Request("http://localhost:3000/api/destinations?page=1&limit=12")
    );
    const json1 = await res1.json();
    expect(res1.status).toBe(200);
    expect(json1.ok).toBe(true);
    expect(json1.data.total).toBe(100);
    expect(json1.data.destinations).toHaveLength(12);
    expect(json1.data.hasMore).toBe(true);
    expect(json1.data.facets.regions).toContain("Northeast");

    const res2 = await getDestinations(
      new Request("http://localhost:3000/api/destinations?page=2&limit=12")
    );
    const json2 = await res2.json();
    expect(json2.data.destinations).toHaveLength(12);
    const page1Slugs = new Set(json1.data.destinations.map((d) => d.slug));
    expect(json2.data.destinations.some((d) => page1Slugs.has(d.slug))).toBe(false);

    const resNE = await getDestinations(
      new Request("http://localhost:3000/api/destinations?region=Northeast&sort=budget-asc&limit=50")
    );
    const jsonNE = await resNE.json();
    expect(jsonNE.data.total).toBe(15);
    expect(jsonNE.data.destinations.every((d) => d.region === "Northeast")).toBe(true);
    expect(Number(jsonNE.data.destinations[0].avgDailyCostLow)).toBeLessThanOrEqual(
      Number(jsonNE.data.destinations[jsonNE.data.destinations.length - 1].avgDailyCostLow)
    );
  });

  it("returns diverse regional picks for guests and personalized weighted recommendations for signed-in users", async () => {
    const guestRes = await getRecommended(
      new Request("http://localhost:3000/api/destinations/recommended?limit=7")
    );
    const guestJson = await guestRes.json();
    expect(guestJson.data.isPersonalized).toBe(false);
    expect(guestJson.data.destinations).toHaveLength(7);

    mockAuth.mockResolvedValue({ user: { id: "user-1" } });
    mockUserFindUnique.mockResolvedValue({
      travelInterests: ["Spiritual and Religious", "Heritage and History"],
      defaultBudget: 15000,
      homeCity: "Delhi",
    });
    mockWishlistFindMany.mockResolvedValue([]);

    const userRes = await getRecommended(
      new Request("http://localhost:3000/api/destinations/recommended?limit=5&month=November&days=3")
    );
    const userJson = await userRes.json();
    expect(userJson.data.isPersonalized).toBe(true);
    expect(userJson.data.destinations[0].recommendationScore).toBeGreaterThanOrEqual(70);
    expect(userJson.data.destinations[0].recommendationExplanation).toMatch(/Recommended because/i);
  });

  it("computes nearby destinations dynamically for a destination slug", async () => {
    const res = await getNearby(
      new Request("http://localhost:3000/api/destinations/jaipur-rajasthan/nearby?limit=4"),
      { params: Promise.resolve({ slug: "jaipur-rajasthan" }) }
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.data.nearby).toHaveLength(4);
    expect(json.data.nearby.some((d) => d.slug === "jaipur-rajasthan")).toBe(false);
    expect(typeof json.data.nearby[0].distanceKm).toBe("number");
  });

  it("enforces user ownership on DELETE /api/wishlist/[id]", async () => {
    mockAuth.mockResolvedValue(null);
    const unauthRes = await deleteWishlistById(
      new Request("http://localhost:3000/api/wishlist/wish-1", { method: "DELETE" }),
      { params: Promise.resolve({ id: "wish-1" }) }
    );
    expect(unauthRes.status).toBe(401);

    mockAuth.mockResolvedValue({ user: { id: "user-1" } });
    mockWishlistFindFirst.mockResolvedValue(null);
    const missingRes = await deleteWishlistById(
      new Request("http://localhost:3000/api/wishlist/wish-missing", { method: "DELETE" }),
      { params: Promise.resolve({ id: "wish-missing" }) }
    );
    expect(missingRes.status).toBe(404);

    mockWishlistFindFirst.mockResolvedValue({
      id: "wish-1",
      userId: "user-1",
      destinationId: "dest-1",
    });
    mockWishlistDelete.mockResolvedValue({ id: "wish-1" });
    const okRes = await deleteWishlistById(
      new Request("http://localhost:3000/api/wishlist/wish-1", { method: "DELETE" }),
      { params: Promise.resolve({ id: "wish-1" }) }
    );
    const okJson = await okRes.json();
    expect(okRes.status).toBe(200);
    expect(okJson.data.deleted).toBe(true);
  });
});
