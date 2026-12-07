import type { ListRoomsQuery, RoomScope } from "@/entities/room";

export const ROOM_PAGE_DEFAULT = 1;
export const ROOM_LIMIT_DEFAULT = 20;
export const ROOM_LIMIT_MAX = 100;
export const ROOM_SEARCH_MAX_LENGTH = 100;
export const ROOM_SEARCH_DEBOUNCE_MS = 350;

export interface RoomsListQuery {
  page: number;
  limit: number;
  search: string;
  scope: RoomScope;
}

export function toListRoomsQuery(query: RoomsListQuery): ListRoomsQuery {
  const limit = Math.min(Math.max(query.limit, 1), ROOM_LIMIT_MAX);
  return {
    page: query.page,
    limit,
    scope: query.scope,
    ...(query.search ? { search: query.search } : {}),
  };
}

/** Keeps the visible page inside the range the server reported. */
export function pageWithinRange(page: number, totalPages: number): number {
  if (totalPages <= 0) return 1;
  if (page < 1) return 1;
  if (page > totalPages) return totalPages;
  return page;
}
