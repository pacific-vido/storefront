type RoomNoticeListener = () => void;

let pendingNotice: string | null = null;
const listeners = new Set<RoomNoticeListener>();

function emitRoomNotice(): void {
  for (const listener of listeners) listener();
}

export function queueRoomNotice(message: string): void {
  pendingNotice = message;
  emitRoomNotice();
}

export function clearRoomNotice(): void {
  if (pendingNotice === null) return;
  pendingNotice = null;
  emitRoomNotice();
}

export function subscribeRoomNotice(listener: RoomNoticeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRoomNotice(): string | null {
  return pendingNotice;
}

export function getServerRoomNotice(): null {
  return null;
}
