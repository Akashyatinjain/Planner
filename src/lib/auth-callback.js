const CALLBACK_BASE = "https://tripcraft.invalid";

export function getAuthCallbackPath(value) {
  if (typeof value !== "string" || !value.startsWith("/")) return null;

  try {
    const url = new URL(value, CALLBACK_BASE);
    if (url.origin !== CALLBACK_BASE || url.pathname.startsWith("//")) return null;

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function withAuthCallback(path, callbackPath) {
  if (!callbackPath) return path;

  const url = new URL(path, CALLBACK_BASE);
  url.searchParams.set("callbackUrl", callbackPath);
  return `${url.pathname}${url.search}`;
}
