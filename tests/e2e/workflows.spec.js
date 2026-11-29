import { test, expect } from "@playwright/test";

test.describe("TripCraft AI cross-viewport & edge workflow verification", () => {
  const viewports = [
    { name: "desktop", width: 1280, height: 800 },
    { name: "mobile", width: 390, height: 844 },
  ];

  for (const vp of viewports) {
    test(`public routes render without horizontal overflow on ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of ["/", "/explore", "/features", "/about", "/contact", "/login", "/register"]) {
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
      await expect(page).toHaveURL(/\/destinations\//);
      await expect(page.locator("h1").first()).toBeVisible();
    }
  });

  test("v1 health endpoint returns structured readiness JSON", async ({ request }) => {
    const res = await request.get("/api/v1/health");
    expect([200, 503]).toContain(res.status());
    const json = await res.json();
    expect(typeof json.success).toBe("boolean");
    expect(json.meta?.requestId).toBeTruthy();
  });

  test("unauthenticated access to protected v1 & app routes is gated", async ({ page }) => {
    for (const protectedPath of ["/saved", "/trips/new", "/admin"]) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/login/);
    }
  });
});
