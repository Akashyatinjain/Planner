import { test, expect } from "@playwright/test";

test.describe("TripCraft AI cross-viewport & edge workflow verification", () => {
  const viewports = [
    { name: "desktop", width: 1280, height: 800 },
    { name: "tablet", width: 820, height: 1180 },
    { name: "mobile", width: 390, height: 844 },
  ];

  for (const vp of viewports) {
    test(`public routes render without horizontal overflow on ${vp.name}`, async ({ page }) => {
      test.setTimeout(90000);
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of [
        "/",
        "/explore",
        "/download",
        "/offline",
        "/features",
        "/about",
        "/contact",
        "/login",
        "/register",
      ]) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2
        );
        expect(overflow, `Horizontal overflow detected on ${route} (${vp.name})`).toBe(false);
      }
    });
  }

  test("skip-to-main link focuses main landmark via keyboard", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: /Skip to main content/i });
    await expect(skipLink).toBeFocused();
  });

  test("explore navigates cleanly to destination detail page", async ({ page }) => {
    await page.goto("/explore");
    const firstCardLink = page.locator('a[href^="/destinations/"]').first();
    if ((await firstCardLink.count()) > 0) {
      await firstCardLink.click();
      await expect(page).toHaveURL(/\/destinations\//, { timeout: 15000 });
      await expect(page.locator("h1").first()).toBeVisible({ timeout: 15000 });
    }
  });

  test("explore loads 100-destination atlas with server pagination, category chips, and URL syncing", async ({
    page,
  }) => {
    await page.goto("/explore");
    await expect(page.getByText(/Showing 12 of 100 destinations/i).first()).toBeVisible({ timeout: 15000 });

    const loadMoreBtn = page.getByRole("button", { name: /Load More Destinations/i });
    await expect(loadMoreBtn).toBeVisible();
    await loadMoreBtn.click();
    await expect(page.getByText(/Showing 24 of 100 destinations/i).first()).toBeVisible({ timeout: 15000 });

    await page.getByRole("button", { name: "Hidden Gems", exact: true }).click();
    await expect(page).toHaveURL(/category=Hidden(\+|%20)Gems/, { timeout: 15000 });
    await expect(page.getByText(/Filtered Destinations/i)).toBeVisible({ timeout: 15000 });
  });

  test("destination detail page renders enriched itinerary, reach hubs, permit advisory, and nearby cards", async ({
    page,
  }) => {
    await page.goto("/destinations/tawang-arunachal-pradesh");
    await expect(page.getByRole("heading", { name: /Tawang/i }).first()).toBeVisible();
    await expect(page.getByText(/Permit & Protected Entry Requirements/i)).toBeVisible();
    await expect(page.getByText(/Suggested .* Itinerary/i)).toBeVisible();
    await expect(page.getByText(/How to Reach/i)).toBeVisible();
    await expect(page.getByText(/Nearby Destinations to Pair/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /Start Planning/i }).first()).toHaveAttribute(
      "href",
      /\/trips\/new\?destination=Tawang/
    );
  });

  test("v1 health endpoint returns structured readiness JSON", async ({ request }) => {
    const res = await request.get("/api/v1/health");
    expect([200, 503]).toContain(res.status());
    const json = await res.json();
    expect(typeof json.success).toBe("boolean");
    expect(json.meta?.requestId).toBeTruthy();
  });

  test("download hub & PWA manifest assets load cleanly with installation steps", async ({
    page,
    request,
  }) => {
    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);

    await page.goto("/download");
    await expect(page.getByRole("heading", { name: /Download & Install TripCraft AI/i })).toBeVisible();
    await expect(page.getByText("https://tripcraftwithakash.vercel.app/", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Android \(Chrome \/ Edge\)/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /iPhone & iPad \(Safari\)/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Windows & macOS Desktop/i })).toBeVisible();
  });

  test("unauthenticated access to protected v1 & app routes is gated", async ({ page }) => {
    for (const protectedPath of ["/saved", "/trips/new", "/admin"]) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/login/);
    }
  });
});
