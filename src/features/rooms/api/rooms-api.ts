import { parseRoom, parseRoomList, type CreateRoomRequest, type ListRoomsQuery, type Room, type RoomListResponse, type UpdateRoomRequest } from "@/entities/room";
import { API_PATHS, ApiError, apiRequest } from "@/shared";
import { ROOM_LIMIT_MAX, ROOM_SEARCH_MAX_LENGTH } from "../model/rooms-query";

export function buildRoomsPath(query: ListRoomsQuery = {}): string {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) {
    params.set("limit", String(Math.min(Math.max(query.limit, 1), ROOM_LIMIT_MAX)));
  }
  const search = query.search?.trim().slice(0, ROOM_SEARCH_MAX_LENGTH);
  if (search) params.set("search", search);
  if (query.scope) params.set("scope", query.scope);
  const qs = params.toString();
  return qs.length > 0 ? `${API_PATHS.rooms}?${qs}` : API_PATHS.rooms;
}

export function roomPath(id: string): string {
  return `${API_PATHS.rooms}/${encodeURIComponent(id)}`;
}

export async function listRooms(query: ListRoomsQuery = {}, signal?: AbortSignal): Promise<RoomListResponse> {
  const result = await apiRequest(buildRoomsPath(query), { method: "GET", signal });
  const list = parseRoomList(result.body);
  if (!list) throw new ApiError("server", result.status);
  return list;
}

export async function getRoom(id: string, signal?: AbortSignal): Promise<Room> {
  const result = await apiRequest(roomPath(id), { method: "GET", signal });
  const room = parseRoom(result.body);
  if (!room) throw new ApiError("server", result.status);
  return room;
}

export async function createRoom(input: CreateRoomRequest): Promise<Room> {
  const json: CreateRoomRequest = { title: input.title };
  if (input.description !== undefined) json.description = input.description;
  const result = await apiRequest(API_PATHS.rooms, { method: "POST", json });
  if (result.status !== 201) throw new ApiError("server", result.status);
  const room = parseRoom(result.body);
  if (!room) throw new ApiError("server", result.status);
  return room;
}

export async function updateRoom(id: string, input: UpdateRoomRequest): Promise<Room> {
  const json: UpdateRoomRequest = {};
  if (input.title !== undefined) json.title = input.title;
  if (input.description !== undefined) json.description = input.description;
  if (json.title === undefined && json.description === undefined) {
    throw new ApiError("validation", 400);
  }
  const result = await apiRequest(roomPath(id), { method: "PATCH", json });
  const room = parseRoom(result.body);
  if (!room) throw new ApiError("server", result.status);
  return room;
}

export async function deleteRoom(id: string): Promise<void> {
  const result = await apiRequest(roomPath(id), { method: "DELETE" });
  if (result.status !== 204 || result.body !== null) {
    throw new ApiError("server", result.status);
  }
}
