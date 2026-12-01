export function getAppOrigin(requestOrigin) {
  const appUrl =
    process.env.APP_URL ||
    process.env.AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    requestOrigin ||
    "http://localhost:3000";

  return new URL(appUrl).origin;
}

export function getTripInviteUrl(token, requestOrigin) {
  return new URL(`/trips/invite/${encodeURIComponent(token)}`, getAppOrigin(requestOrigin)).href;
}
