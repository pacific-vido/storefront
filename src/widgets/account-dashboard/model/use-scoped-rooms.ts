"use client";

import { useEffect, useRef, useState } from "react";
import type { Room, RoomScope } from "@/entities/room";
import { getAuthSnapshot } from "@/features/auth";
import { listRooms, roomErrorMessage } from "@/features/rooms";
import { ApiError } from "@/shared";

export const DASHBOARD_ROOM_LIMIT = 4;

type Phase = "loading" | "ready" | "error";

export function useScopedRooms(
  scope: RoomScope,
  userId: string,
  enabled: boolean,
  onUnauthorized: () => void,
): {
  phase: Phase;
  rooms: Room[];
  error: string | null;
  retry: () => void;
} {
  const [boundUserId, setBoundUserId] = useState(userId);
  const [reload, setReload] = useState(0);
  const [phase, setPhase] = useState<Phase>("loading");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const onUnauthorizedRef = useRef(onUnauthorized);

  useEffect(() => {
    onUnauthorizedRef.current = onUnauthorized;
  }, [onUnauthorized]);

  if (boundUserId !== userId) {
    setBoundUserId(userId);
    setRooms([]);
    setPhase("loading");
    setError(null);
  }

  useEffect(() => {
    if (!enabled || userId === "") return;
    const current = ++seq.current;
    const controller = new AbortController();
    const requestedUser = userId;
    void (async () => {
      try {
        const next = await listRooms({ page: 1, limit: DASHBOARD_ROOM_LIMIT, scope }, controller.signal);
        if (current !== seq.current || controller.signal.aborted) return;
        if (getAuthSnapshot().user?.id !== requestedUser) return;
        setRooms(next.items);
        setPhase("ready");
        setError(null);
      } catch (caught) {
        if (current !== seq.current || controller.signal.aborted) return;
        if (getAuthSnapshot().user?.id !== requestedUser) return;
        if (caught instanceof ApiError && caught.kind === "unauthorized") {
          onUnauthorizedRef.current();
          return;
        }
        setRooms([]);
        setPhase("error");
        setError(roomErrorMessage(caught));
      }
    })();
    return () => {
      controller.abort();
      seq.current += 1;
    };
  }, [enabled, reload, scope, userId]);

  function retry() {
    setError(null);
    setRooms([]);
    setPhase("loading");
    setReload((value) => value + 1);
  }

  return { phase, rooms, error, retry };
}
