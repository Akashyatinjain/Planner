import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const password = "Audit-local-Example9!";

async function expectStatus(response, status) {
  expect(response.status(), await response.text()).toBe(status);
  return (await response.json()).data;
}

async function registerAndSignIn(page, origin, name) {
  const email = `workflow-${randomUUID()}@example.test`;
  const headers = { origin };
  const registration = await expectStatus(await page.request.post("/api/auth/register", {
    headers, data: { email, password, name },
  }), 201);
  expect(registration.devVerificationToken).toBeTruthy();
  await expectStatus(await page.request.post("/api/auth/verify-email", {
    headers, data: { token: registration.devVerificationToken },
  }), 200);
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/, { timeout: 30_000 });
  return registration.user;
}

test("authenticated trip lifecycle with persisted planning, sharing and expenses", async ({ browser, page, baseURL }) => {
  test.skip(process.env.TRIPCRAFT_E2E_DB !== "1", "Uses a disposable local app and database.");
  const origin = new URL(baseURL).origin;
  const db = new URL(process.env.DATABASE_URL);
  const local = ["localhost", "127.0.0.1"];
  expect(local).toContain(new URL(origin).hostname);
  expect(local).toContain(db.hostname);

  test.setTimeout(240_000);
  const viewerContext = await browser.newContext({ baseURL, viewport: { width: 820, height: 1180 } });
  const anonymousContext = await browser.newContext({ baseURL });
  const viewerPage = await viewerContext.newPage();
  const publicPage = await anonymousContext.newPage();
  const headers = { origin };
  let tripPath;

  try {
    const owner = await registerAndSignIn(page, origin, "Workflow Owner");
    const viewer = await registerAndSignIn(viewerPage, origin, "Workflow Viewer");
    const title = `Workflow ${randomUUID()}`;
    const start = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
    const end = new Date(Date.now() + 23 * 86_400_000).toISOString().slice(0, 10);
    const payload = {
      title, originName: "Ahmedabad", destinationName: "Udaipur", destinationCountry: "India",
      startDate: start, endDate: end, adultsCount: 2, totalBudget: 20000, preferredEndTime: "21:30",
      interests: ["Culture", "Local food"], transportModes: ["CAR", "WALKING"], status: "DRAFT",
    };
    const key = randomUUID();
    const create = () => page.request.post("/api/v1/trips", {
      headers: { ...headers, "idempotency-key": key }, data: payload,
    });
    const saved = await expectStatus(await create(), 201);
    tripPath = `/api/v1/trips/${saved.trip.id}`;
    const retry = await expectStatus(await create(), 201);
    expect(retry.trip.id).toBe(saved.trip.id);
    const tripUrl = `/trips/${saved.trip.id}`;

    const searchUrl = `/api/v1/trips?q=${encodeURIComponent(title)}`;
    const privateSearch = await expectStatus(await viewerPage.request.get(searchUrl), 200);
    expect(privateSearch.items).toHaveLength(0);
    await expectStatus(await page.request.patch(tripPath, {
      headers: { origin: "https://example.test" }, data: { preferredEndTime: "20:30" },
    }), 403);
    const updated = await expectStatus(await page.request.patch(tripPath, {
      headers, data: { expectedVersion: saved.trip.version, preferredEndTime: "20:30", totalBudget: 22000 },
    }), 200);
    expect(updated.trip.preferredEndTime).toBe("20:30");

    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(`/trips/new?draftTripId=${saved.trip.id}`);
    await expect(page.locator("#tripTitle")).toHaveValue(title);
    for (let step = 0; step < 4; step++) {
      await page.getByRole("button", { name: "Next Step" }).click();
    }
    await expect(page.getByText(/20:30/)).toBeVisible();
    const generationResponse = page.waitForResponse((response) =>
      response.url().endsWith("/itinerary/generate") && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Generate AI Itinerary" }).click();
    const accepted = await generationResponse;
    expect(accepted.status(), await accepted.text()).toBe(202);
    await expect(page).toHaveURL(new RegExp(tripUrl + "/itinerary$"), { timeout: 85_000 });

    const waitForGeneration = async (id) => {
      const path = `/api/v1/generation-jobs/${id}`;
      await expect.poll(async () => {
        const result = await expectStatus(await page.request.get(path), 200);
        if (result.job.status === "FAILED") return result.job.errorMessage || "FAILED";
        return result.job.status;
      }, { timeout: 85_000, intervals: [300, 1000, 2000] }).toBe("COMPLETED");
    };
    const itinerary = await expectStatus(await page.request.get(`${tripPath}/itinerary`), 200);
    expect(itinerary.days).toHaveLength(3);
    expect(itinerary.days.map(({ localDate }) => localDate)).toEqual([
      start, new Date(Date.parse(start) + 86_400_000).toISOString().slice(0, 10), end,
    ]);
    expect(itinerary.days.every(({ activities }) => activities.length > 0)).toBe(true);
    await page.goto(`${tripUrl}/itinerary`);
    await expect(page.locator("main")).toContainText("Itinerary");

    const day = itinerary.days[0];
    const regeneration = await expectStatus(await page.request.post(`${tripPath}/days/${day.id}/regenerate`, {
      headers, data: {},
    }), 202);
    await waitForGeneration(regeneration.job.id);
    const regenerated = await expectStatus(await page.request.get(`${tripPath}/itinerary`), 200);
    expect(regenerated.days[1].id).toBe(itinerary.days[1].id);

    await page.goto(`${tripUrl}/collaborators`);
    const permissions = page.getByRole("combobox", { name: "Permission Level" });
    await permissions.click();
    await page.getByRole("option", { name: /Viewer/ }).click();
    const inviteResponse = page.waitForResponse((response) =>
      response.url().endsWith("/invitations") && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Generate Link" }).click();
    const legacyInvite = await expectStatus(await inviteResponse, 201);
    expect(new URL(legacyInvite.inviteUrl).origin).toBe(origin);
    await viewerPage.goto(legacyInvite.inviteUrl);
    const inviteAccepted = viewerPage.waitForResponse((response) =>
      response.url().endsWith("/respond") && response.request().method() === "POST"
    );
    await viewerPage.getByRole("button", { name: "Accept Invite" }).click();
    const acceptance = await inviteAccepted;
    expect(acceptance.status(), await acceptance.text()).toBe(200);
    await expect(viewerPage).toHaveURL(new RegExp(tripUrl + "(?:/|$)"), { timeout: 30_000 });

    const invite = await expectStatus(await page.request.post(`${tripPath}/invitations`, {
      headers, data: { role: "VIEWER" },
    }), 201);
    expect(new URL(invite.inviteUrl).origin).toBe(origin);
    const token = new URL(invite.inviteUrl).pathname.split("/").at(-1);
    await expectStatus(await viewerPage.request.post(`/api/v1/invitations/${token}/accept`, {
      headers, data: { action: "ACCEPT" },
    }), 200);
    await viewerPage.goto(invite.inviteUrl);
    await expect(viewerPage.getByRole("heading", { name: "Trip invitation unavailable" })).toBeVisible();
    expect((await expectStatus(await viewerPage.request.get(searchUrl), 200)).items).toHaveLength(1);
    await expectStatus(await viewerPage.request.patch(tripPath, { headers, data: { title: "Denied" } }), 403);

    const meal = await expectStatus(await page.request.post(`${tripPath}/expenses`, {
      headers, data: {
        title: "Group dinner", amount: 600, currency: "INR", category: "FOOD", paidById: owner.id,
        participants: [{ userId: owner.id }, { userId: viewer.id }],
      },
    }), 201);
    const expense = await expectStatus(await page.request.patch(`${tripPath}/expenses/${meal.expense.id}`, {
      headers, data: { amount: 650 },
    }), 200);
    expect(expense.expense.convertedAmountMinor).toBe(65000);
    await expectStatus(await page.request.post(`${tripPath}/settlements`, {
      headers, data: { fromUserId: viewer.id, toUserId: owner.id, amount: 325, confirmImmediately: true },
    }), 201);
    const withExpense = await expectStatus(await page.request.get(tripPath), 200);
    expect(withExpense.trip.budget.actualMinor).toBe(65000);

    await expectStatus(await page.request.post(`${tripPath}/stays`, {
      headers, data: { name: "Local test hotel", checkInDate: end, checkOutDate: start, nightlyRate: 2500 },
    }), 422);
    const stay = await expectStatus(await page.request.post(`${tripPath}/stays`, {
      headers, data: { name: "Local test hotel", checkInDate: start, checkOutDate: end, nightlyRate: 2500, isConfirmed: true },
    }), 201);
    expect(stay.stay.totalCost).toBe(5000);
    expect(stay.stay.verificationStatus).toBe("ESTIMATED");
    const withStay = await expectStatus(await page.request.get(`${tripPath}/itinerary`), 200);
    expect(withStay.budgetSummary.breakdownMinor.accommodation).toBe(500000);
    await expectStatus(await page.request.post(`${tripPath}/transport`, {
      headers, data: { originName: "Ahmedabad", destinationName: "Udaipur", departAtUtc: "yesterday" },
    }), 422);

    const share = await expectStatus(await page.request.post(`${tripPath}/share`, { headers, data: {} }), 200);
    expect(new URL(share.shareUrl).origin).toBe(origin);
    await publicPage.goto(share.shareUrl);
    await expect(publicPage.getByText(title, { exact: true }).first()).toBeVisible();
    await expectStatus(await page.request.delete(`${tripPath}/share`, { headers }), 200);
    await publicPage.goto(share.shareUrl);
    await expect(publicPage.getByRole("heading", { name: "Off the charted route" })).toBeVisible();
    await expect(publicPage.getByText(title, { exact: true })).toHaveCount(0);

    const exported = await page.request.get(`${tripPath}/export?format=json`);
    expect(exported.status(), await exported.text()).toBe(200);
    expect((await exported.json()).expenses[0].amount).toBe(650);
    const calendar = await page.request.get(`${tripPath}/export?format=ics`);
    expect(calendar.status(), await calendar.text()).toBe(200);
    expect(await calendar.text()).toMatch(/DTSTART:\d{8}T\d{6}Z/);

    await page.goto("/trips");
    await page.getByRole("textbox", { name: "Search trips" }).fill(title);
    await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
    expect(pageErrors).toEqual([]);
    await expectStatus(await page.request.delete(tripPath, { headers }), 200);
    tripPath = null;
    expect((await expectStatus(await page.request.get(searchUrl), 200)).items).toHaveLength(0);
    await expectStatus(await viewerPage.request.delete("/api/v1/users/me", {
      headers, data: { confirmEmail: viewer.email, currentPassword: password },
    }), 200);
    await expectStatus(await viewerPage.request.get("/api/v1/users/me"), 401);
  } finally {
    if (tripPath) await page.request.delete(tripPath, { headers }).catch(() => {});
    await Promise.all([viewerContext.close(), anonymousContext.close()]);
  }
});
