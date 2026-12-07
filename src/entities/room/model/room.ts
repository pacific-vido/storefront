export const ROOM_ROLES = ["OWNER", "EDITOR", "VIEWER"] as const;

export type RoomRole = (typeof ROOM_ROLES)[number];

export const ROOM_SCOPES = ["all", "owned", "shared"] as const;

export type RoomScope = (typeof ROOM_SCOPES)[number];

export interface Room {
  id: string;
  title: string;
  description: string;
  ownerId: string;
  myRole: RoomRole;
  createdAt: string;
  updatedAt: string;
}

export interface RoomListResponse {
  items: Room[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ListRoomsQuery {
  page?: number;
  limit?: number;
  search?: string;
  scope?: RoomScope;
}

export interface CreateRoomRequest {
  title: string;
  description?: string;
}

export interface UpdateRoomRequest {
  title?: string;
  description?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isRoomRole(value: unknown): value is RoomRole {
  return value === "OWNER" || value === "EDITOR" || value === "VIEWER";
}

export function isRoomScope(value: unknown): value is RoomScope {
  return value === "all" || value === "owned" || value === "shared";
}

export function parseRoom(value: unknown): Room | null {
  if (!isRecord(value)) return null;
  if (!isUuid(value.id) || !isUuid(value.ownerId)) return null;
  if (!isBoundedString(value.title, 1, 80)) return null;
  if (!isBoundedString(value.description, 0, 400)) return null;
  if (!isRoomRole(value.myRole)) return null;
  if (!isTimestamp(value.createdAt) || !isTimestamp(value.updatedAt)) return null;
  return {
    id: value.id,
    title: value.title,
    description: value.description,
    ownerId: value.ownerId,
    myRole: value.myRole,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

export function parseRoomList(value: unknown): RoomListResponse | null {
  if (!isRecord(value) || !Array.isArray(value.items)) return null;
  const items: Room[] = [];
  for (const item of value.items) {
    const room = parseRoom(item);
    if (!room) return null;
    items.push(room);
  }
  const pagination = parsePagination(value.pagination);
  if (!pagination) return null;
  return { items, pagination };
}

export function formatRoomTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date);
}

function parsePagination(value: unknown): RoomListResponse["pagination"] | null {
  if (!isRecord(value)) return null;
  if (!isPage(value.page) || !isLimit(value.limit)) return null;
  if (!isCount(value.total) || !isCount(value.totalPages)) return null;
  return {
    page: value.page,
    limit: value.limit,
    total: value.total,
    totalPages: value.totalPages,
  };
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.length >= 10 && value.length <= 40 && !Number.isNaN(Date.parse(value));
}

function isPage(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 1_000_000;
}

function isLimit(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 100;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1_000_000;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isBoundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max;
}
