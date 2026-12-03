import Ably from "ably";

const globalForAbly = globalThis;

export function getAblyRestClient() {
  if (!process.env.ABLY_API_KEY) return null;
  if (!globalForAbly.__ablyRest) {
    globalForAbly.__ablyRest = new Ably.Rest(process.env.ABLY_API_KEY);
  }
  return globalForAbly.__ablyRest;
}

/**
 * Publish a real-time event to a trip's private Ably channel.
 * Silently no-ops when ABLY_API_KEY is not configured.
 */
export async function publishTripEvent(tripId, eventName, payload = {}) {
  if (!tripId) return false;
  try {
    const client = getAblyRestClient();
    if (!client) return false;
    const channel = client.channels.get(`trip:${tripId}`);
    await channel.publish(eventName, {
      ...payload,
      timestamp: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    console.warn("[ABLY_PUBLISH_WARN]", err.message);
    return false;
  }
}
