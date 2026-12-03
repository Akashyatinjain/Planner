"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Subscribe to private trip real-time updates & member presence via Ably.
 * Gracefully degrades to idle when ABLY_API_KEY is not configured.
 */
export function useTripRealtime(tripId, currentUser, onEvent, enabled) {
  const handler = useRef(onEvent);
  useEffect(() => { handler.current = onEvent; }, [onEvent]);
  const { id: userId, name, image } = currentUser || {};
  const [onlineMembers, setOnlineMembers] = useState([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    setConnected(false);
    setOnlineMembers([]);
    if (!enabled || !tripId || !userId) return;
    let client = null;
    let channel = null;
    let active = true;

    function clearPresence() {
      if (!active) return;
      setConnected(false);
      setOnlineMembers([]);
    }

    async function init() {
      try {
        const authUrl = `/api/ably/auth?tripId=${encodeURIComponent(tripId)}`;
        const { BaseRealtime, FetchRequest, RealtimePresence, WebSocketTransport } = await import("ably/modular");
        if (!active) return;

        client = new BaseRealtime({
          authUrl,
          clientId: userId,
          plugins: {
            WebSocketTransport,
            FetchRequest,
            RealtimePresence,
          },
        });

        client.connection.on("connected", () => {
          if (active) setConnected(true);
        });
        for (const state of ["disconnected", "suspended", "failed", "closed"]) {
          client.connection.on(state, clearPresence);
        }

        channel = client.channels.get(`trip:${tripId}`);

        await channel.presence.enter({
          name: name || "Collaborator",
          image: image || null,
        });

        const refreshPresence = async () => {
          try {
            const members = await channel.presence.get();
            if (active) {
              setOnlineMembers(
                members.map((m) => ({
                  clientId: m.clientId,
                  name: m.data?.name || "Traveller",
                  image: m.data?.image || null,
                }))
              );
            }
          } catch {
            // Ignore presence error
          }
        };

        await channel.presence.subscribe(["enter", "leave", "update"], refreshPresence);
        refreshPresence();

        await channel.subscribe((msg) => {
          if (active && msg.data?.actorId !== userId) handler.current?.(msg.name, msg.data);
        });
      } catch {
        clearPresence();
        client?.close();
      }
    }

    init();

    return () => {
      active = false;
      try {
        if (channel) channel.presence.leave().catch(() => {});
        if (client) client.close();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [enabled, tripId, userId, name, image]);

  return { onlineMembers, connected };
}
