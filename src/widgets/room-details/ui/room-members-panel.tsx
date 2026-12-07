"use client";

import { useEffect, useRef, useState } from "react";
import {
  ROOM_ROLE_LABEL,
  formatRoomTimestamp,
  memberMenuActions,
  orderRoomInvitations,
  orderRoomMembers,
  roomActionsFor,
  type InvitableRoomRole,
  type RoomInvitation,
  type RoomMember,
  type RoomRole,
} from "@/entities/room";
import { initialsFor } from "@/entities/user";
import { getAuthSnapshot } from "@/features/auth";
import {
  ChangeMemberRoleDialog,
  InviteMemberDialog,
  LeaveRoomDialog,
  RemoveMemberDialog,
  RevokeInvitationDialog,
  listRoomInvitations,
  listRoomMembers,
  memberErrorMessage,
} from "@/features/room-members";
import { ApiError } from "@/shared";
import { Badge, Button, DropdownMenu, DropdownMenuItem, Skeleton, StatusPanel } from "@/shared/ui";

export interface MemberSummary {
  status: "loading" | "ready" | "error";
  count: number | null;
}

type DialogState =
  | { kind: "invite" }
  | { kind: "role"; member: RoomMember; nextRole: InvitableRoomRole }
  | { kind: "remove"; member: RoomMember }
  | { kind: "revoke"; invitation: RoomInvitation }
  | { kind: "leave" }
  | null;

export function RoomMembersPanel({
  roomId,
  roomTitle,
  userId,
  myRole,
  listGeneration,
  onSummary,
  onNotice,
  onLeft,
  onForbidden,
  onUnavailable,
  onUnauthorized,
}: {
  roomId: string;
  roomTitle: string;
  userId: string;
  myRole: RoomRole;
  listGeneration: number;
  onSummary: (summary: MemberSummary) => void;
  onNotice: (message: string) => void;
  onLeft: () => void;
  onForbidden: () => void;
  onUnavailable: () => void;
  onUnauthorized: () => void;
}) {
  const actions = roomActionsFor(myRole);
  const [members, setMembers] = useState<RoomMember[] | null>(null);
  const [invitations, setInvitations] = useState<RoomInvitation[] | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [invitationError, setInvitationError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reload, setReload] = useState(0);
  const seq = useRef(0);
  const summaryRef = useRef(onSummary);
  const unavailableRef = useRef(onUnavailable);
  const unauthorizedRef = useRef(onUnauthorized);

  useEffect(() => {
    summaryRef.current = onSummary;
    unavailableRef.current = onUnavailable;
    unauthorizedRef.current = onUnauthorized;
  }, [onSummary, onUnauthorized, onUnavailable]);

  useEffect(() => {
    const request = ++seq.current;
    const controller = new AbortController();
    const requestedUser = userId;
    void (async () => {
      try {
        const nextMembers = await listRoomMembers(roomId, controller.signal);
        if (request !== seq.current || controller.signal.aborted) return;
        if (getAuthSnapshot().user?.id !== requestedUser) return;
        let nextInvitations: RoomInvitation[] | null = null;
        let nextInvitationError: string | null = null;
        if (actions.canManageMembers) {
          try {
            nextInvitations = await listRoomInvitations(roomId, controller.signal);
          } catch (error) {
            if (request !== seq.current || controller.signal.aborted) return;
            if (getAuthSnapshot().user?.id !== requestedUser) return;
            if (error instanceof ApiError && error.kind === "unauthorized") {
              unauthorizedRef.current();
              return;
            }
            if (error instanceof ApiError && error.kind === "not-found") {
              unavailableRef.current();
              return;
            }
            nextInvitationError = memberErrorMessage(error);
          }
        }
        if (request !== seq.current || controller.signal.aborted) return;
        if (getAuthSnapshot().user?.id !== requestedUser) return;
        setMembers(nextMembers);
        setInvitations(nextInvitations);
        setInvitationError(nextInvitationError);
        setPhase("ready");
        setLoadError(null);
      } catch (error) {
        if (request !== seq.current || controller.signal.aborted) return;
        if (getAuthSnapshot().user?.id !== requestedUser) return;
        if (error instanceof ApiError && error.kind === "unauthorized") {
          unauthorizedRef.current();
          return;
        }
        if (error instanceof ApiError && error.kind === "not-found") {
          unavailableRef.current();
          return;
        }
        setMembers(null);
        setInvitations(null);
        setDialog(null);
        setPhase("error");
        setLoadError(memberErrorMessage(error));
      }
    })();
    return () => {
      controller.abort();
      seq.current += 1;
    };
  }, [actions.canManageMembers, listGeneration, reload, roomId, userId]);

  useEffect(() => {
    if (phase === "loading") return;
    if (phase === "error") {
      summaryRef.current({ status: "error", count: null });
      return;
    }
    if (members) summaryRef.current({ status: "ready", count: members.length });
  }, [members, phase]);

  function forbid() {
    setDialog(null);
    onForbidden();
  }

  function retry() {
    summaryRef.current({ status: "loading", count: null });
    setPhase("loading");
    setLoadError(null);
    setBanner(null);
    setDialog(null);
    setReload((value) => value + 1);
  }

  function replaceMember(next: RoomMember) {
    setMembers((current) => orderRoomMembers((current ?? []).map((item) => (item.userId === next.userId ? next : item))));
    setDialog(null);
    setBanner(null);
    onNotice("Role updated.");
  }

  function forgetMember(user: string) {
    setMembers((current) => (current ?? []).filter((item) => item.userId !== user));
    setDialog(null);
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-bold">Members</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          {actions.canManageMembers ? (
            <Button type="button" onClick={() => setDialog({ kind: "invite" })}>
              Invite member
            </Button>
          ) : null}
          {actions.canLeave ? (
            <Button type="button" variant="secondary" onClick={() => setDialog({ kind: "leave" })}>
              Leave room
            </Button>
          ) : null}
        </div>
      </div>
      {banner ? (
        <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {banner}
        </p>
      ) : null}
      {phase === "loading" ? (
        <div role="status" aria-label="Loading members" className="mt-4 space-y-3">
          <p className="text-sm text-muted">Loading members…</p>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : null}
      {phase === "error" ? (
        <div className="mt-4">
          <StatusPanel
            title="Members could not be loaded"
            body={loadError ?? "Something went wrong. Try again."}
            action={
              <Button type="button" onClick={retry}>
                Retry
              </Button>
            }
          />
        </div>
      ) : null}
      {phase === "ready" && members ? (
        <ul className="mt-4 space-y-3">
          {members.length === 0 ? (
            <li>
              <StatusPanel title="No members yet." body="People who join this room will appear here." />
            </li>
          ) : (
            members.map((member) => {
              const menu = memberMenuActions(myRole, member.role);
              const nextRole: InvitableRoomRole | null =
                member.role === "EDITOR" ? "VIEWER" : member.role === "VIEWER" ? "EDITOR" : null;
              return (
                <li key={member.userId} className="flex min-w-0 items-start gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4">
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-extrabold text-brand"
                  >
                    {initialsFor(member.displayName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-semibold">{member.displayName}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Badge tone={member.role === "OWNER" ? "brand" : "neutral"}>{ROOM_ROLE_LABEL[member.role]}</Badge>
                      <span className="text-xs text-muted">Joined {formatRoomTimestamp(member.joinedAt)}</span>
                    </div>
                  </div>
                  {menu.canChangeRole || menu.canRemove ? (
                    <DropdownMenu label={`Actions for ${member.displayName}`}>
                      {menu.canChangeRole && nextRole ? (
                        <DropdownMenuItem onSelect={() => setDialog({ kind: "role", member, nextRole })}>
                          {nextRole === "EDITOR" ? "Change to editor" : "Change to viewer"}
                        </DropdownMenuItem>
                      ) : null}
                      {menu.canRemove ? (
                        <DropdownMenuItem destructive onSelect={() => setDialog({ kind: "remove", member })}>
                          Remove from room
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenu>
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
      {actions.canManageMembers ? (
        <section aria-label="Pending invitations" className="mt-8 min-w-0">
          <h2 className="text-lg font-bold">Pending invitations</h2>
          {invitationError ? (
            <div className="mt-4">
              <StatusPanel
                title="Invitations could not be loaded"
                body={invitationError}
                action={
                  <Button type="button" onClick={retry}>
                    Retry
                  </Button>
                }
              />
            </div>
          ) : null}
          {!invitationError && invitations && invitations.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No pending invitations.</p>
          ) : null}
          {!invitationError && invitations && invitations.length > 0 ? (
            <ul className="mt-4 space-y-3">
              {invitations.map((invitation) => (
                <li key={invitation.id} className="min-w-0 rounded-2xl border border-border bg-card p-3 sm:p-4">
                  <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="break-all font-semibold">{invitation.email}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge>{ROOM_ROLE_LABEL[invitation.grantedRole]}</Badge>
                        <Badge tone="brand">Pending</Badge>
                      </div>
                      <p className="mt-2 text-xs text-muted">Sent {formatRoomTimestamp(invitation.createdAt)}</p>
                      <p className="mt-1 text-xs text-muted">Expires {formatRoomTimestamp(invitation.expiresAt)}</p>
                    </div>
                    <Button type="button" variant="secondary" className="shrink-0" onClick={() => setDialog({ kind: "revoke", invitation })}>
                      Revoke invitation
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
      {dialog?.kind === "invite" ? (
        <InviteMemberDialog
          roomId={roomId}
          onClose={() => setDialog(null)}
          onCreated={(invitation) => {
            setInvitations((current) => orderRoomInvitations([invitation, ...(current ?? []).filter((item) => item.id !== invitation.id)]));
            setInvitationError(null);
            setDialog(null);
            setBanner(null);
            onNotice("Invitation sent.");
          }}
          onForbidden={forbid}
          onUnavailable={onUnavailable}
          onUnauthorized={onUnauthorized}
        />
      ) : null}
      {dialog?.kind === "role" ? (
        <ChangeMemberRoleDialog
          roomId={roomId}
          member={dialog.member}
          nextRole={dialog.nextRole}
          onClose={() => setDialog(null)}
          onUpdated={replaceMember}
          onForbidden={forbid}
          onUnavailable={onUnavailable}
          onUnauthorized={onUnauthorized}
          onMissing={() => {
            forgetMember(dialog.member.userId);
            setBanner("This member is no longer in the room.");
          }}
        />
      ) : null}
      {dialog?.kind === "remove" ? (
        <RemoveMemberDialog
          roomId={roomId}
          member={dialog.member}
          onClose={() => setDialog(null)}
          onRemoved={() => {
            forgetMember(dialog.member.userId);
            setBanner(null);
            onNotice("Member removed.");
          }}
          onForbidden={forbid}
          onUnavailable={onUnavailable}
          onUnauthorized={onUnauthorized}
          onMissing={() => {
            forgetMember(dialog.member.userId);
            setBanner("This member is no longer in the room.");
          }}
        />
      ) : null}
      {dialog?.kind === "revoke" ? (
        <RevokeInvitationDialog
          roomId={roomId}
          invitation={dialog.invitation}
          onClose={() => setDialog(null)}
          onRevoked={() => {
            setInvitations((current) => (current ?? []).filter((item) => item.id !== dialog.invitation.id));
            setDialog(null);
            setBanner(null);
            onNotice("Invitation revoked.");
          }}
          onForbidden={forbid}
          onUnavailable={onUnavailable}
          onUnauthorized={onUnauthorized}
          onMissing={() => {
            setInvitations((current) => (current ?? []).filter((item) => item.id !== dialog.invitation.id));
            setDialog(null);
            setBanner("This invitation is no longer active.");
          }}
        />
      ) : null}
      {dialog?.kind === "leave" ? (
        <LeaveRoomDialog
          roomId={roomId}
          roomTitle={roomTitle}
          onClose={() => setDialog(null)}
          onLeft={onLeft}
          onForbidden={forbid}
          onUnavailable={onUnavailable}
          onUnauthorized={onUnauthorized}
        />
      ) : null}
    </div>
  );
}
