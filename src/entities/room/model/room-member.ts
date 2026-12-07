import { isRoomRole, type RoomRole } from "./room";

export const INVITABLE_ROOM_ROLES = ["EDITOR", "VIEWER"] as const;

export type InvitableRoomRole = (typeof INVITABLE_ROOM_ROLES)[number];

export interface RoomMember {
  userId: string;
  displayName: string;
  role: RoomRole;
  joinedAt: string;
}

export interface RoomInvitation {
  id: string;
  email: string;
  grantedRole: InvitableRoomRole;
  status: "PENDING";
  expiresAt: string;
  createdAt: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isInvitableRoomRole(value: unknown): value is InvitableRoomRole {
  return value === "EDITOR" || value === "VIEWER";
}

export function parseRoomMember(value: unknown): RoomMember | null {
  if (!isRecord(value)) return null;
  if (!isUuid(value.userId)) return null;
  if (!isBoundedString(value.displayName, 1, 60)) return null;
  if (!isRoomRole(value.role)) return null;
  if (!isTimestamp(value.joinedAt)) return null;
  return {
    userId: value.userId,
    displayName: value.displayName,
    role: value.role,
    joinedAt: value.joinedAt,
  };
}

export function parseRoomMemberList(value: unknown): RoomMember[] | null {
  if (!isRecord(value) || !Array.isArray(value.items)) return null;
  const items: RoomMember[] = [];
  for (const item of value.items) {
    const member = parseRoomMember(item);
    if (!member) return null;
    items.push(member);
  }
  return orderRoomMembers(items);
}

/** Owner first. Everyone else keeps the server order. */
export function orderRoomMembers(items: readonly RoomMember[]): RoomMember[] {
  const owners: RoomMember[] = [];
  const rest: RoomMember[] = [];
  for (const item of items) {
    if (item.role === "OWNER") owners.push(item);
    else rest.push(item);
  }
  return [...owners, ...rest];
}

export function parseRoomInvitation(value: unknown): RoomInvitation | null {
  if (!isRecord(value)) return null;
  if (!isUuid(value.id)) return null;
  if (!isEmail(value.email)) return null;
  if (!isInvitableRoomRole(value.grantedRole)) return null;
  if (value.status !== "PENDING") return null;
  if (!isTimestamp(value.expiresAt) || !isTimestamp(value.createdAt)) return null;
  return {
    id: value.id,
    email: value.email,
    grantedRole: value.grantedRole,
    status: "PENDING",
    expiresAt: value.expiresAt,
    createdAt: value.createdAt,
  };
}

export function parseRoomInvitationList(value: unknown): RoomInvitation[] | null {
  if (!isRecord(value) || !Array.isArray(value.items)) return null;
  const items: RoomInvitation[] = [];
  for (const item of value.items) {
    const invitation = parseRoomInvitation(item);
    if (!invitation) return null;
    items.push(invitation);
  }
  return orderRoomInvitations(items);
}

/** Newest invitation first. */
export function orderRoomInvitations(items: readonly RoomInvitation[]): RoomInvitation[] {
  return [...items].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.length >= 10 && value.length <= 40 && !Number.isNaN(Date.parse(value));
}

function isEmail(value: unknown): value is string {
  return typeof value === "string" && value.length >= 3 && value.length <= 254 && EMAIL.test(value);
}

function isBoundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
