"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderLock, Plus, UserRound } from "lucide-react";
import { RoomCard, type Room } from "@/entities/room";
import { endLocalSession, getAuthSnapshot, useAuth } from "@/features/auth";
import { CreateRoomDialog, clearRoomNotice, queueRoomNotice } from "@/features/rooms";
import { Button, Skeleton, StatusPanel, clearToasts } from "@/shared/ui";
import { useScopedRooms } from "../model/use-scoped-rooms";

const roomGridClass =
  "grid grid-cols-1 gap-4 @min-[40rem]:grid-cols-2 @min-[52rem]:grid-cols-3 @min-[80rem]:grid-cols-4";

const viewAllClass =
  "shrink-0 rounded-sm text-sm font-semibold text-link underline decoration-brand/40 underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2";

export function DashboardScreen() {
  const auth = useAuth();
  const router = useRouter();
  const userId = auth.user?.id ?? "";
  const enabled = auth.status === "authenticated" && userId !== "";
  const [boundUserId, setBoundUserId] = useState(userId);
  const [creating, setCreating] = useState(false);
  const replaceRef = useRef(router.replace);
  const pushRef = useRef(router.push);
  const noticeUser = useRef<string | null>(null);

  if (boundUserId !== userId) {
    setBoundUserId(userId);
    setCreating(false);
  }

  const owned = useScopedRooms("owned", userId, enabled, redirectToLogin);
  const shared = useScopedRooms("shared", userId, enabled, redirectToLogin);

  useEffect(() => {
    replaceRef.current = router.replace;
    pushRef.current = router.push;
  }, [router]);

  useEffect(() => {
    if (auth.status === "unauthenticated") replaceRef.current("/login");
  }, [auth.status]);

  useEffect(() => {
    if (noticeUser.current && noticeUser.current !== userId) {
      clearRoomNotice();
      clearToasts();
    }
    noticeUser.current = userId;
  }, [userId]);

  function redirectToLogin() {
    endLocalSession("session-ended");
    replaceRef.current("/login");
  }

  function openCreate() {
    setCreating(true);
  }

  function onCreated(room: Room) {
    const snapshot = getAuthSnapshot();
    if (snapshot.status !== "authenticated" || snapshot.user?.id !== userId) return;
    setCreating(false);
    queueRoomNotice("Room created.");
    pushRef.current(`/rooms/${room.id}`);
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

  const { user } = auth;

  return (
    <section className="@container w-full min-w-0">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Dashboard</h1>
          <p className="mt-2 break-words text-sm text-muted sm:text-base">Welcome back, {user.displayName}</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Button type="button" className="w-full sm:w-auto" onClick={openCreate}>
            Create room
          </Button>
          <Button asChild variant="secondary" className="w-full sm:w-auto">
            <Link href="/rooms" prefetch={false}>
              View all rooms
            </Link>
          </Button>
        </div>
      </div>

      <nav aria-label="Quick actions" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Button type="button" variant="secondary" className="w-full justify-start" onClick={openCreate}>
          <Plus aria-hidden="true" className="size-4" />
          Create a room
        </Button>
        <Button asChild variant="secondary" className="w-full justify-start">
          <Link href="/rooms" prefetch={false}>
            <FolderLock aria-hidden="true" className="size-4" />
            Browse rooms
          </Link>
        </Button>
        <Button asChild variant="secondary" className="w-full justify-start">
          <Link href="/profile" prefetch={false}>
            <UserRound aria-hidden="true" className="size-4" />
            Manage profile
          </Link>
        </Button>
      </nav>

      <RoomSection
        headingId="my-rooms-heading"
        title="My Rooms"
        loadingLabel="Loading your rooms…"
        errorTitle="Rooms could not be loaded"
        phase={owned.phase}
        rooms={owned.rooms}
        error={owned.error}
        onRetry={owned.retry}
        onOpen={(room) => pushRef.current(`/rooms/${room.id}`)}
        empty={
          <StatusPanel
            title="No rooms yet."
            body="Create your first room to start organizing and sharing videos."
            action={
              <Button type="button" onClick={openCreate}>
                Create room
              </Button>
            }
          />
        }
      />

      <RoomSection
        headingId="shared-rooms-heading"
        title="Shared with me"
        loadingLabel="Loading shared rooms…"
        errorTitle="Shared rooms could not be loaded"
        phase={shared.phase}
        rooms={shared.rooms}
        error={shared.error}
        onRetry={shared.retry}
        onOpen={(room) => pushRef.current(`/rooms/${room.id}`)}
        empty={<p className="text-sm text-muted">No shared rooms yet.</p>}
        showViewAll={shared.phase === "ready" && shared.rooms.length > 0}
      />

      {creating ? (
        <CreateRoomDialog onClose={() => setCreating(false)} onCreated={onCreated} onUnauthorized={redirectToLogin} />
      ) : null}
    </section>
  );
}

function ViewAllLink() {
  return (
    <Link href="/rooms" prefetch={false} className={viewAllClass}>
      View all
    </Link>
  );
}

function RoomSection({
  headingId,
  title,
  loadingLabel,
  errorTitle,
  phase,
  rooms,
  error,
  onRetry,
  onOpen,
  empty,
  showViewAll = true,
}: {
  headingId: string;
  title: string;
  loadingLabel: string;
  errorTitle: string;
  phase: "loading" | "ready" | "error";
  rooms: Room[];
  error: string | null;
  onRetry: () => void;
  onOpen: (room: Room) => void;
  empty: ReactNode;
  showViewAll?: boolean;
}) {
  return (
    <section aria-labelledby={headingId} className="mt-10 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={headingId} className="text-lg font-semibold">
          {title}
        </h2>
        {showViewAll ? <ViewAllLink /> : null}
      </div>
      <div className="mt-4 min-w-0">
        {phase === "loading" ? <RoomsSkeleton label={loadingLabel} /> : null}
        {phase === "error" ? (
          <StatusPanel
            title={errorTitle}
            body={error ?? "Something went wrong. Try again."}
            action={
              <Button type="button" onClick={onRetry}>
                Retry
              </Button>
            }
          />
        ) : null}
        {phase === "ready" && rooms.length === 0 ? empty : null}
        {phase === "ready" && rooms.length > 0 ? (
          <ul aria-label={title} className={roomGridClass}>
            {rooms.map((room) => (
              <li key={room.id} className="min-w-0">
                <RoomCard room={room} privacyLabel="Private room" onOpen={onOpen} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

function RoomsSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label}>
      <p className="sr-only">{label}</p>
      <div className={roomGridClass}>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-40 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
