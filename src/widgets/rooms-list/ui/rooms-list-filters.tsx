"use client";

import type { RoomScope } from "@/entities/room";
import { ROOM_SEARCH_MAX_LENGTH, type RoomsListQuery } from "@/features/rooms";
import { Button, Input, Label } from "@/shared/ui";

const SCOPES: Array<{ value: RoomScope; label: string }> = [
  { value: "all", label: "All rooms" },
  { value: "owned", label: "My rooms" },
  { value: "shared", label: "Shared with me" },
];

export function RoomsListFilters({
  searchInput,
  scope,
  onSearchInput,
  onScope,
}: {
  searchInput: string;
  scope: RoomsListQuery["scope"];
  onSearchInput: (value: string) => void;
  onScope: (scope: RoomScope) => void;
}) {
  return (
    <div className="mt-6 space-y-4">
      <div role="group" aria-label="Room categories" className="flex flex-wrap gap-2">
        {SCOPES.map((item) => {
          const selected = scope === item.value;
          return (
            <Button
              key={item.value}
              type="button"
              variant={selected ? "default" : "secondary"}
              aria-pressed={selected}
              onClick={() => onScope(item.value)}
            >
              {item.label}
            </Button>
          );
        })}
      </div>
      <div className="min-w-0 max-w-xl">
        <Label htmlFor="room-search">Search rooms</Label>
        <div className="relative mt-1">
          <Input
            id="room-search"
            type="search"
            value={searchInput}
            maxLength={ROOM_SEARCH_MAX_LENGTH}
            autoComplete="off"
            placeholder="Search by name"
            className={searchInput ? "pr-16" : undefined}
            onChange={(event) => onSearchInput(event.target.value.slice(0, ROOM_SEARCH_MAX_LENGTH))}
          />
          {searchInput ? (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute top-1/2 right-2 inline-flex min-h-8 -translate-y-1/2 items-center rounded-md px-2 text-sm font-semibold text-muted"
              onClick={() => onSearchInput("")}
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
