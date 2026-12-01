import { afterEach, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";
import { apiAction } from "@/lib/api-action";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function stubResponse(body, status, headers = {}) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status, headers })));
}

it.each([
  { success: false, error: { message: "Invalid request data.", details: [{ field: "endDate", message: "Check the return date." }] } },
  { ok: false, error: "Validation failed", details: { endDate: ["Check the return date."] } },
])("reports field details for validation failures", async (payload) => {
  stubResponse(JSON.stringify(payload), 422, { "X-Request-Id": "validation-reference" });
  await expect(apiRequest("/api/trips")).rejects.toMatchObject({
    name: "ApiClientError",
    status: 422,
    message: "End date. Check the return date.",
    details: [{ field: "endDate", message: "Check the return date." }],
    requestId: "validation-reference",
  });
});

it("reports a network failure once without resending a write", async () => {
  const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  vi.stubGlobal("fetch", fetchMock);

  await expect(apiAction("/api/trips", { method: "POST", body: "{}" })).resolves.toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Check your connection"), {});
});

it("reports a server reference when the gateway returns non-JSON", async () => {
  stubResponse("<html>Bad Gateway</html>", 502, { "X-Request-Id": "gateway-reference" });
  await expect(apiAction("/api/trips")).resolves.toBeNull();
  expect(toast.error).toHaveBeenCalledWith(
    "The service is temporarily unavailable. Try again shortly.",
    { description: "Request reference gateway-reference" }
  );
});

it("rejects unreadable successful responses", async () => {
  stubResponse("<html>Sign in</html>", 200);
  await expect(apiRequest("/api/trips")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});

it("allows a successful response with no content", async () => {
  stubResponse(null, 204);
  await expect(apiAction("/api/trips/abc", { method: "DELETE" })).resolves.toMatchObject({ data: null });
  expect(toast.error).not.toHaveBeenCalled();
});

it("preserves the content type for browser-managed file uploads", async () => {
  const body = new FormData();
  body.append("file", new Blob(["file contents"]), "test.txt");
  const suppliedHeaders = new Headers({ "X-Request-Id": "upload-reference" });
  stubResponse(JSON.stringify({ ok: true, data: { url: "https://example.test/upload" } }), 201);

  await apiRequest("/api/upload", { method: "POST", headers: suppliedHeaders, body });

  const options = fetch.mock.calls[0][1];
  expect(options.body).toBe(body);
  expect(options.headers.get("Content-Type")).toBeNull();
  expect(options.headers.get("X-Request-Id")).toBe("upload-reference");
});

it("keeps intentionally aborted requests quiet", async () => {
  const controller = new AbortController();
  controller.abort();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(controller.signal.reason));
  await expect(apiAction("/api/trips", { signal: controller.signal })).resolves.toBeNull();
  expect(toast.error).not.toHaveBeenCalled();
});

it("shows the server's wait time when a request is rate limited", async () => {
  stubResponse(JSON.stringify({ ok: false, error: "Slow down" }), 429, { "Retry-After": "15" });
  await expect(apiRequest("/api/trips")).rejects.toMatchObject({
    status: 429,
    message: "Too many requests. Try again in 15 seconds.",
  });
});
