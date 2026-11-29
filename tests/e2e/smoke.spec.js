import { test, expect } from "@playwright/test";

test.describe("TripCraft AI smoke flows", () => {
  test("landing page renders hero and quick planner", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Your Next Adventure Starts Here/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Generate My Trip/i })).toBeVisible();
  });

  test("explore page filters curated destinations", async ({ page }) => {
    await page.goto("/explore");
    await expect(page.getByRole("heading", { name: /Explore Destinations/i })).toBeVisible();
    await page.getByPlaceholder(/Search places/i).fill("Manali");
    await expect(page.getByRole("heading", { name: /Manali/i }).first()).toBeVisible();
  });

  test("unauthenticated access to protected dashboard redirects to login", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });
});
