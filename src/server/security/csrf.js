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

  const originHeader = request.headers.get("origin") ?? request.headers.get("referer");
  if (!originHeader) return;

  let originUrl;
  try {
    originUrl = new URL(originHeader);
  } catch {
    throw new AuthorizationError("Invalid request Origin header.");
  }

  const env = getServerEnv();
  const requestUrl = new URL(request.url);
  const allowedOrigins = new Set([requestUrl.origin, new URL(env.effectiveAppUrl).origin]);

  if (env.TRUST_PROXY || process.env.VERCEL === "1") {
    const protocol = request.headers.get("x-forwarded-proto")?.trim();
    const host = request.headers.get("host");
    if ((protocol === "https" || protocol === "http") && host) {
      const proxyOrigin = URL.canParse(protocol + "://" + host)
        ? new URL(protocol + "://" + host).origin
        : null;
      if (proxyOrigin) allowedOrigins.add(proxyOrigin);
    }
  }

  if (!allowedOrigins.has(originUrl.origin)) {
    throw new AuthorizationError("Cross-origin request rejected.");
  }
}
