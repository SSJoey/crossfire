/**
 * After a short drop the SDK opens a new socket, and `room.send` writes to it at once, before the
 * reconnect's JOIN handshake is done. The server only takes JOIN or LEAVE frames from a client
 * that is still joining (audit 1), so a game message in that gap gets the player kicked as
 * "protocol" (NOTES.md 2026-11-20; a busy laptop's game loop easily lands in it). The client holds
 * its messages during the gap. While the socket is still closed the SDK queues them as before,
 * and they go out after the handshake.
 */

interface SdkRoomLike {
  reconnection: { isReconnecting: boolean };
  connection?: { isOpen: boolean };
}

/** True while a reconnect's socket is open but its JOIN handshake isn't done yet. */
export function inHandshakeGap(room: SdkRoomLike): boolean {
  return room.reconnection.isReconnecting && room.connection?.isOpen === true;
}

/** Wraps `room.send` so nothing goes out in the gap (dropped: inputs are resent every tick). */
export function holdDuringHandshake<R extends SdkRoomLike & { send: (...args: never[]) => unknown }>(
  room: R,
): R {
  const send = room.send.bind(room) as (...args: unknown[]) => unknown;
  (room as unknown as { send: (...args: unknown[]) => unknown }).send = (...args: unknown[]) =>
    inHandshakeGap(room) ? undefined : send(...args);
  return room;
}

/**
 * Runs `fn` after a reconnect, once the rejoin is acknowledged. The SDK calls `onReconnect`
 * listeners first and sends the JOIN ack right after, with the guard above already off: a send
 * straight from a listener got the player kicked as "protocol" (NOTES.md 2026-12-05).
 */
export function sendAfterReconnect(room: { onReconnect: (cb: () => void) => unknown }, fn: () => void): void {
  room.onReconnect(() => queueMicrotask(fn));
}
