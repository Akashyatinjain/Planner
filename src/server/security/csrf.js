import { AuthorizationError } from "@/lib/errors";
import { getServerEnv } from "@/config/env";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Validate `Origin` / `Referer` and `Sec-Fetch-Site` headers on mutating API calls
 * to mitigate cross-site request forgery in cookie-authenticated browser sessions.
 * @param {Request} request
 */
export function verifyOriginCsrf(request) {
  if (!request || !MUTATING_METHODS.has(request.method)) return;

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    throw new AuthorizationError("Cross-site state-changing requests are not permitted.");
  }

  const originHeader = request.headers.get("origin");
  if (!originHeader) return;

  let originUrl;
  try {
    originUrl = new URL(originHeader);
  } catch {
    throw new AuthorizationError("Invalid request Origin header.");
  }

  const env = getServerEnv();
  const allowedHosts = new Set();

  const hostHeader = request.headers.get("host");
  if (hostHeader) allowedHosts.add(hostHeader.toLowerCase());

  try {
    allowedHosts.add(new URL(env.effectiveAppUrl).host.toLowerCase());
  } catch {
    // Ignore malformed fallback
  }

  if (!allowedHosts.has(originUrl.host.toLowerCase())) {
    throw new AuthorizationError("Cross-origin request rejected.");
  }
}
