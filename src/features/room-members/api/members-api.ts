import {
  parseRoom,
  parseRoomInvitation,
  parseRoomInvitationList,
  parseRoomMember,
  parseRoomMemberList,
  type InvitableRoomRole,
  type Room,
  type RoomInvitation,
  type RoomMember,
} from "@/entities/room";
import { API_PATHS, ApiError, apiRequest } from "@/shared";
import { isInvitationToken } from "../model/invitation-token";

const acceptFlights = new Map<string, Promise<Room>>();

export function roomMembersPath(roomId: string): string {
  return `${API_PATHS.rooms}/${encodeURIComponent(roomId)}/members`;
}

export function roomMemberPath(roomId: string, userId: string): string {
  return `${roomMembersPath(roomId)}/${encodeURIComponent(userId)}`;
}

export function roomLeavePath(roomId: string): string {
  return `${API_PATHS.rooms}/${encodeURIComponent(roomId)}/leave`;
}

export function roomInvitationsPath(roomId: string): string {
  return `${API_PATHS.rooms}/${encodeURIComponent(roomId)}/invitations`;
}

export function roomInvitationPath(roomId: string, invitationId: string): string {
  return `${roomInvitationsPath(roomId)}/${encodeURIComponent(invitationId)}`;
}

export function acceptInvitationPath(): string {
  return `${API_PATHS.rooms}/invitations/accept`;
}

export async function listRoomMembers(roomId: string, signal?: AbortSignal): Promise<RoomMember[]> {
  const result = await apiRequest(roomMembersPath(roomId), { method: "GET", signal });
  const members = parseRoomMemberList(result.body);
  if (!members) throw new ApiError("server", result.status);
  return members;
}

export async function updateRoomMemberRole(
  roomId: string,
  userId: string,
  role: InvitableRoomRole,
): Promise<RoomMember> {
  const result = await apiRequest(roomMemberPath(roomId, userId), {
    method: "PATCH",
    json: { role },
  });
  if (result.status !== 200) throw new ApiError("server", result.status);
  const member = parseRoomMember(result.body);
  if (!member) throw new ApiError("server", result.status);
  return member;
}

export async function removeRoomMember(roomId: string, userId: string): Promise<void> {
  const result = await apiRequest(roomMemberPath(roomId, userId), { method: "DELETE" });
  if (result.status !== 204 || result.body !== null) throw new ApiError("server", result.status);
}

export async function leaveRoom(roomId: string): Promise<void> {
  const result = await apiRequest(roomLeavePath(roomId), { method: "POST" });
  if (result.status !== 204 || result.body !== null) throw new ApiError("server", result.status);
}

export async function listRoomInvitations(roomId: string, signal?: AbortSignal): Promise<RoomInvitation[]> {
  const result = await apiRequest(roomInvitationsPath(roomId), { method: "GET", signal });
  const invitations = parseRoomInvitationList(result.body);
  if (!invitations) throw new ApiError("server", result.status);
  return invitations;
}

export async function createRoomInvitation(
  roomId: string,
  input: { email: string; role: InvitableRoomRole },
): Promise<RoomInvitation> {
  const result = await apiRequest(roomInvitationsPath(roomId), {
    method: "POST",
    json: { email: input.email, role: input.role },
  });
  if (result.status !== 201) throw new ApiError("server", result.status);
  const invitation = parseRoomInvitation(result.body);
  if (!invitation) throw new ApiError("server", result.status);
  return invitation;
}

export async function revokeRoomInvitation(roomId: string, invitationId: string): Promise<void> {
  const result = await apiRequest(roomInvitationPath(roomId, invitationId), { method: "DELETE" });
  if (result.status !== 204 || result.body !== null) throw new ApiError("server", result.status);
}

/**
 * One acceptance request per token. A second click or a Strict Mode remount
 * shares the same promise and does not post the token again.
 */
export function acceptRoomInvitation(token: string): Promise<Room> {
  if (!isInvitationToken(token)) return Promise.reject(new ApiError("validation", 400));
  const existing = acceptFlights.get(token);
  if (existing) return existing;
  const promise = postAcceptance(token).finally(() => {
    if (acceptFlights.get(token) === promise) acceptFlights.delete(token);
  });
  acceptFlights.set(token, promise);
  return promise;
}

export function resetRoomMemberApiForTests(): void {
  acceptFlights.clear();
}

async function postAcceptance(token: string): Promise<Room> {
  const result = await apiRequest(acceptInvitationPath(), {
    method: "POST",
    json: { token },
  });
  if (result.status !== 200) throw new ApiError("server", result.status);
  const room = parseRoom(result.body);
  if (!room) throw new ApiError("server", result.status);
  return room;
}
