"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api-client";
import {
  BaseRealtime,
  FetchRequest,
  RealtimePresence,
  WebSocketTransport,
} from "ably/modular";

/**
 * Subscribe to private trip real-time updates & member presence via Ably.
 * Gracefully degrades to idle when ABLY_API_KEY is not configured.
 */
export function useTripRealtime(tripId, currentUser, onEvent) {
  const [onlineMembers, setOnlineMembers] = useState([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    setConnected(false);
    setOnlineMembers([]);
    if (!tripId || !currentUser?.id) return;
    const controller = new AbortController();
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
        await apiRequest(authUrl, { signal: controller.signal });
        if (!active) return;

        client = new BaseRealtime({
          authUrl,
          clientId: currentUser.id,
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
          name: currentUser.name || "Collaborator",
          image: currentUser.image || null,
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
          if (active && msg.data?.actorId !== currentUser.id && onEvent) {
            onEvent(msg.name, msg.data);
          }
        });
      } catch {
        clearPresence();
        client?.close();
      }
    }

    init();

    return () => {
      active = false;
      controller.abort();
      try {
        if (channel) channel.presence.leave().catch(() => {});
        if (client) client.close();
      } catch {
        // Ignore cleanup errors
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, currentUser?.id]);

  return { onlineMembers, connected };
}
