"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RoomCard, type Room, type RoomScope } from "@/entities/room";
import { endLocalSession, getAuthSnapshot, useAuth } from "@/features/auth";
import {
  CreateRoomDialog,
  DeleteRoomDialog,
  EditRoomDialog,
  ROOM_LIMIT_DEFAULT,
  ROOM_PAGE_DEFAULT,
  ROOM_SEARCH_DEBOUNCE_MS,
  ROOM_SEARCH_MAX_LENGTH,
  clearRoomNotice,
  listRooms,
  pageWithinRange,
  queueRoomNotice,
  roomErrorMessage,
  toListRoomsQuery,
  type RoomsListQuery,
} from "@/features/rooms";
import { ApiError } from "@/shared";
import { Button, Skeleton, StatusPanel, clearToasts, hideToast, showToast, type ToastHandle } from "@/shared/ui";
import { RoomsListFilters } from "./rooms-list-filters";

const initialQuery: RoomsListQuery = {
  page: ROOM_PAGE_DEFAULT,
  limit: ROOM_LIMIT_DEFAULT,
  search: "",
  scope: "all",
};

const roomGridClass =
  "grid grid-cols-1 gap-4 @min-[40rem]:grid-cols-2 @min-[52rem]:grid-cols-3 @min-[80rem]:grid-cols-4";

type Phase = "loading" | "ready" | "error";
type DialogState = { type: "create" } | { type: "edit"; room: Room } | { type: "delete"; room: Room } | null;

export function RoomsListScreen() {
  const auth = useAuth();
  const router = useRouter();
  const userId = auth.user?.id ?? "";
  const [boundUserId, setBoundUserId] = useState(userId);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState<RoomsListQuery>(initialQuery);
  const [reload, setReload] = useState(0);
  const [phase, setPhase] = useState<Phase>("loading");
  const [list, setList] = useState<Awaited<ReturnType<typeof listRooms>> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const actionToast = useRef<ToastHandle>({ id: null });
  const searchRef = useRef("");
  const listSeq = useRef(0);
  const noticeUser = useRef<string | null>(null);
  const replaceRef = useRef(router.replace);
  const pushRef = useRef(router.push);

  if (boundUserId !== userId) {
    setBoundUserId(userId);
    setSearchInput("");
    setQuery(initialQuery);
    setList(null);
    setPhase("loading");
    setLoadError(null);
    setDialog(null);
  }

  useEffect(() => {
    replaceRef.current = router.replace;
    pushRef.current = router.push;
  }, [router]);

  useEffect(() => {
    if (noticeUser.current && noticeUser.current !== userId) {
      clearRoomNotice();
      clearToasts();
      searchRef.current = "";
    }
    noticeUser.current = userId;
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchInput.trim().slice(0, ROOM_SEARCH_MAX_LENGTH);
      if (searchRef.current === next) return;
      searchRef.current = next;
      hideToast(actionToast.current);
      setLoadError(null);
      setList(null);
      setPhase("loading");
      setQuery((current) => ({ ...current, search: next, page: 1 }));
    }, ROOM_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (auth.status !== "authenticated" || userId === "") return;
    const seq = ++listSeq.current;
    const controller = new AbortController();
    const requested = query;
    const requestedUser = userId;
    void (async () => {
      try {
        const next = await listRooms(toListRoomsQuery(requested), controller.signal);
        if (seq !== listSeq.current || controller.signal.aborted) return;
        if (getAuthSnapshot().user?.id !== requestedUser) return;
        const target = pageWithinRange(requested.page, next.pagination.totalPages);
        if (target !== requested.page) {
          setQuery((current) => ({ ...current, page: target }));
          return;
        }
        setList(next);
        setPhase("ready");
        setLoadError(null);
      } catch (error) {
        if (seq !== listSeq.current || controller.signal.aborted) return;
        if (getAuthSnapshot().user?.id !== requestedUser) return;
        if (error instanceof ApiError && error.kind === "unauthorized") {
          endLocalSession("session-ended");
          replaceRef.current("/login");
          return;
        }
        setList(null);
        setPhase("error");
        setLoadError(roomErrorMessage(error));
      }
    })();
    return () => {
      controller.abort();
      listSeq.current += 1;
    };
  }, [auth.status, query, reload, userId]);

  function beginLoad() {
    setLoadError(null);
    setList(null);
    setPhase("loading");
    setReload((value) => value + 1);
  }

  function changeScope(scope: RoomScope) {
    hideToast(actionToast.current);
    setLoadError(null);
    setList(null);
    setPhase("loading");
    setQuery((current) => ({ ...current, scope, page: 1 }));
  }

  function changePage(page: number) {
    setLoadError(null);
    setList(null);
    setPhase("loading");
    setQuery((current) => ({ ...current, page }));
  }

  function redirectToLogin() {
    endLocalSession("session-ended");
    replaceRef.current("/login");
  }

  function onCreated(room: Room) {
    const snapshot = getAuthSnapshot();
    if (snapshot.status !== "authenticated" || snapshot.user?.id !== userId) return;
    setDialog(null);
    queueRoomNotice("Room created.");
    pushRef.current(`/rooms/${room.id}`);
  }

  function onRoomUpdated() {
    setDialog(null);
    hideToast(actionToast.current);
    queueRoomNotice("Room updated.");
    beginLoad();
  }

  function onRoomDeleted() {
    setDialog(null);
    hideToast(actionToast.current);
    queueRoomNotice("Room deleted.");
    beginLoad();
  }

  function onActionForbidden() {
    setDialog(null);
    clearRoomNotice();
    showToast(actionToast.current, "You do not have permission to perform this action.", "alert");
    beginLoad();
  }

  function onActionUnavailable() {
    setDialog(null);
    clearRoomNotice();
    showToast(actionToast.current, "Room not found or unavailable.", "alert");
    beginLoad();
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

  const empty = list && list.items.length === 0 ? emptyCopy(query) : null;

  return (
    <section className="@container min-w-0">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Rooms</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">Your private spaces for sharing and organizing videos.</p>
        </div>
        <Button type="button" className="w-full sm:w-auto" onClick={() => setDialog({ type: "create" })}>
          Create room
        </Button>
      </div>
      <RoomsListFilters
        searchInput={searchInput}
        scope={query.scope}
        onSearchInput={(value) => setSearchInput(value.slice(0, ROOM_SEARCH_MAX_LENGTH))}
        onScope={changeScope}
      />
      <div className="mt-6">
        {phase === "loading" ? <RoomsSkeleton /> : null}
        {phase === "error" ? (
          <StatusPanel
            title="Rooms could not be loaded"
            body={loadError ?? "Something went wrong. Try again."}
            action={
              <Button type="button" onClick={beginLoad}>
                Retry
              </Button>
            }
          />
        ) : null}
        {phase === "ready" && empty ? (
          <StatusPanel
            title={empty.title}
            body={empty.body}
            action={
              empty.create ? (
                <Button type="button" onClick={() => setDialog({ type: "create" })}>
                  Create room
                </Button>
              ) : undefined
            }
          />
        ) : null}
        {phase === "ready" && list && list.items.length > 0 ? (
          <>
            <ul className={roomGridClass}>
              {list.items.map((room) => (
                <li key={room.id} className="min-w-0">
                  <RoomCard
                    room={room}
                    onOpen={(selected) => pushRef.current(`/rooms/${selected.id}`)}
                    onEdit={(selected) => setDialog({ type: "edit", room: selected })}
                    onDelete={(selected) => setDialog({ type: "delete", room: selected })}
                  />
                </li>
              ))}
            </ul>
            <RoomsPagination
              page={list.pagination.page}
              total={list.pagination.total}
              totalPages={list.pagination.totalPages}
              onPage={changePage}
            />
          </>
        ) : null}
      </div>
      {dialog?.type === "create" ? (
        <CreateRoomDialog onClose={() => setDialog(null)} onCreated={onCreated} onUnauthorized={redirectToLogin} />
      ) : null}
      {dialog?.type === "edit" ? (
        <EditRoomDialog
          key={dialog.room.id}
          room={dialog.room}
          onClose={() => setDialog(null)}
          onUpdated={onRoomUpdated}
          onForbidden={onActionForbidden}
          onUnavailable={onActionUnavailable}
          onUnauthorized={redirectToLogin}
        />
      ) : null}
      {dialog?.type === "delete" ? (
        <DeleteRoomDialog
          room={dialog.room}
          onClose={() => setDialog(null)}
          onDeleted={onRoomDeleted}
          onForbidden={onActionForbidden}
          onUnavailable={onActionUnavailable}
          onUnauthorized={redirectToLogin}
        />
      ) : null}
    </section>
  );
}

function emptyCopy(query: RoomsListQuery): { title: string; body: string; create: boolean } {
  if (query.search) {
    return { title: "No rooms found.", body: "Try a different search.", create: false };
  }
  if (query.scope === "shared") {
    return {
      title: "No shared rooms yet.",
      body: "Rooms you are invited to will appear here.",
      create: false,
    };
  }
  return {
    title: "No rooms yet.",
    body: "Create your first private room to get started.",
    create: true,
  };
}

function roomCountLabel(total: number): string {
  return total === 1 ? "1 room" : `${total} rooms`;
}

function RoomsPagination({
  page,
  total,
  totalPages,
  onPage,
}: {
  page: number;
  total: number;
  totalPages: number;
  onPage: (page: number) => void;
}) {
  if (totalPages <= 0) return null;
  return (
    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted">{roomCountLabel(total)}</p>
      <div role="group" aria-label="Pagination" className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <p className="text-sm text-muted">
          Page {page} of {totalPages}
        </p>
        <Button type="button" variant="secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

function RoomsSkeleton() {
  return (
    <div role="status" aria-label="Loading rooms" className={roomGridClass}>
      <p className="col-span-full text-sm text-muted">Loading rooms…</p>
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-40 w-full rounded-2xl" />
      ))}
    </div>
  );
}
