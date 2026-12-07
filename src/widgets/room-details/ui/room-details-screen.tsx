"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderLock, Lock } from "lucide-react";
import { ROOM_ROLE_LABEL, formatRoomTimestamp, roomActionsFor, type Room } from "@/entities/room";
import { endLocalSession, getAuthSnapshot, useAuth } from "@/features/auth";
import {
  DeleteRoomDialog,
  EditRoomDialog,
  clearRoomNotice,
  getRoom,
  getRoomNotice,
  getServerRoomNotice,
  queueRoomNotice,
  roomErrorMessage,
  subscribeRoomNotice,
} from "@/features/rooms";
import { ApiError } from "@/shared";
import { Badge, Button, Skeleton, StatusPanel } from "@/shared/ui";

type Phase = "loading" | "ready" | "error" | "unavailable";
type DialogState = "edit" | "delete" | null;

export function RoomDetailsScreen({ roomId }: { roomId: string }) {
  const auth = useAuth();
  const router = useRouter();
  const userId = auth.user?.id ?? "";
  const [boundUserId, setBoundUserId] = useState(userId);
  const [boundRoomId, setBoundRoomId] = useState(roomId);
  const [room, setRoom] = useState<Room | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reload, setReload] = useState(0);
  const notice = useSyncExternalStore(subscribeRoomNotice, getRoomNotice, getServerRoomNotice);
  const roomSeq = useRef(0);
  const noticeUser = useRef<string | null>(null);
  const replaceRef = useRef(router.replace);

  if (boundUserId !== userId || boundRoomId !== roomId) {
    setBoundUserId(userId);
    setBoundRoomId(roomId);
    setRoom(null);
    setPhase("loading");
    setLoadError(null);
    setActionError(null);
    setDialog(null);
  }

  useEffect(() => {
    replaceRef.current = router.replace;
  }, [router]);

  useEffect(() => {
    if (noticeUser.current && noticeUser.current !== userId) clearRoomNotice();
    noticeUser.current = userId;
  }, [userId]);

  useEffect(() => {
    if (auth.status !== "authenticated" || userId === "" || roomId === "") return;
    const seq = ++roomSeq.current;
    const controller = new AbortController();
    const requestedUser = userId;
    const requestedRoom = roomId;
    void (async () => {
      try {
        const next = await getRoom(requestedRoom, controller.signal);
        if (seq !== roomSeq.current || controller.signal.aborted) return;
        if (getAuthSnapshot().user?.id !== requestedUser) return;
        setRoom(next);
        setPhase("ready");
        setLoadError(null);
      } catch (error) {
        if (seq !== roomSeq.current || controller.signal.aborted) return;
        if (getAuthSnapshot().user?.id !== requestedUser) return;
        if (error instanceof ApiError && error.kind === "unauthorized") {
          endLocalSession("session-ended");
          replaceRef.current("/login");
          return;
        }
        setRoom(null);
        setDialog(null);
        if (error instanceof ApiError && error.kind === "not-found") {
          setPhase("unavailable");
          setLoadError(null);
          setActionError(null);
          return;
        }
        setPhase("error");
        setLoadError(roomErrorMessage(error));
      }
    })();
    return () => {
      controller.abort();
      roomSeq.current += 1;
    };
  }, [auth.status, reload, roomId, userId]);

  function redirectToLogin() {
    endLocalSession("session-ended");
    replaceRef.current("/login");
  }

  function showUnavailable() {
    setDialog(null);
    setRoom(null);
    clearRoomNotice();
    setActionError(null);
    setLoadError(null);
    setPhase("unavailable");
  }

  function retry() {
    setRoom(null);
    setDialog(null);
    setLoadError(null);
    setPhase("loading");
    setReload((value) => value + 1);
  }

  function onUpdated(next: Room) {
    if (getAuthSnapshot().user?.id !== userId) return;
    setRoom(next);
    setDialog(null);
    setActionError(null);
    queueRoomNotice("Room updated.");
  }

  function onDeleted() {
    const snapshot = getAuthSnapshot();
    if (snapshot.status !== "authenticated" || snapshot.user?.id !== userId) return;
    setDialog(null);
    setRoom(null);
    queueRoomNotice("Room deleted.");
    replaceRef.current("/rooms");
  }

  function onForbidden() {
    setDialog(null);
    clearRoomNotice();
    setActionError("You do not have permission to perform this action.");
    setReload((value) => value + 1);
  }

  if (auth.status === "initializing") {
    return (
      <p role="status" className="text-sm text-muted">
        Loading your session…
      </p>
    );
  }

  if (auth.status !== "authenticated" || !auth.user) {
    return (
      <p role="status" className="text-sm text-muted">
        Redirecting to sign in…
      </p>
    );
  }

  if (phase === "unavailable") {
    return (
      <section>
        <StatusPanel
          title="Room not found or unavailable."
          body="It may have been removed, or you do not have access."
          action={
            <Button asChild variant="secondary">
              <Link href="/rooms" prefetch={false}>
                Back to rooms
              </Link>
            </Button>
          }
        />
      </section>
    );
  }

  if (phase === "error") {
    return (
      <section>
        <StatusPanel
          title="This room could not be loaded"
          body={loadError ?? "Something went wrong. Try again."}
          action={
            <Button type="button" onClick={retry}>
              Retry
            </Button>
          }
        />
      </section>
    );
  }

  if (phase === "loading" || !room) {
    return (
      <div role="status" aria-label="Loading room" className="space-y-3">
        <p className="text-sm text-muted">Loading room…</p>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full max-w-2xl" />
      </div>
    );
  }

  const actions = roomActionsFor(room.myRole);

  return (
    <section className="min-w-0">
      <Link
        href="/rooms"
        prefetch={false}
        className="text-sm font-semibold text-link underline decoration-brand/40 underline-offset-2"
      >
        All rooms
      </Link>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"
          >
            <FolderLock className="size-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h1 className="break-words font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{room.title}</h1>
            {room.description ? <p className="mt-2 max-w-2xl break-words text-sm text-muted">{room.description}</p> : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge>
                <Lock aria-hidden="true" className="mr-1 size-3" />
                Private room
              </Badge>
              <Badge tone={room.myRole === "OWNER" ? "brand" : "neutral"}>{ROOM_ROLE_LABEL[room.myRole]}</Badge>
            </div>
            <p className="mt-3 text-sm">
              Your role: <span className="font-semibold">{ROOM_ROLE_LABEL[room.myRole]}</span>
            </p>
            <p className="mt-1 text-xs text-muted">Updated {formatRoomTimestamp(room.updatedAt)}</p>
          </div>
        </div>
        {actions.canEdit ? (
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <Button type="button" variant="secondary" onClick={() => setDialog("edit")}>
              Edit room
            </Button>
            {actions.canDelete ? (
              <Button type="button" variant="secondary" onClick={() => setDialog("delete")}>
                Delete room
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <div aria-live="polite">
        {notice ? (
          <p role="status" className="mt-4 rounded-xl border border-border bg-card px-3 py-2 text-sm">
            {notice}
          </p>
        ) : null}
        {actionError ? (
          <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {actionError}
          </p>
        ) : null}
      </div>
      <section aria-label="Room content" className="mt-8">
        <StatusPanel
          title="Your room is ready."
          body="Video uploads and member invitations will be available in a future update."
        />
      </section>
      {dialog === "edit" ? (
        <EditRoomDialog
          key={`${room.id}:${room.updatedAt}`}
          room={room}
          onClose={() => setDialog(null)}
          onUpdated={onUpdated}
          onForbidden={onForbidden}
          onUnavailable={showUnavailable}
          onUnauthorized={redirectToLogin}
        />
      ) : null}
      {dialog === "delete" ? (
        <DeleteRoomDialog
          room={room}
          onClose={() => setDialog(null)}
          onDeleted={onDeleted}
          onForbidden={onForbidden}
          onUnavailable={showUnavailable}
          onUnauthorized={redirectToLogin}
        />
      ) : null}
    </section>
  );
}
