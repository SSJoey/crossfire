/**
 * Stage H3: `fx` is a server-to-client message only. A client that sends one gets nothing for it:
 * the room has no handler beyond the unknown-message count.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MSG, SERVER_MSG } from '@crossfire/shared/types';

const room = readFileSync(resolve(import.meta.dirname, '../../server/src/rooms/HoldRoom.ts'), 'utf8');

describe('the fx message', () => {
  it('is not among the messages a client may send', () => {
    expect(Object.values(MSG)).not.toContain(SERVER_MSG.fx);
  });
  it('the room only ever sends it', () => {
    expect(room).toContain('this.broadcast(SERVER_MSG.fx');
    expect(room).not.toMatch(/onMessage\(\s*SERVER_MSG/);
  });
});
