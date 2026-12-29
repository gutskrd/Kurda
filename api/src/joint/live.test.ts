import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { ClientMessageHandler } from '../realtime/gateway.js';
import { registerJointLive } from './live.js';

const board = randomUUID();
const page = randomUUID();
const hamo = { userId: randomUUID(), familyId: 'one' };
const moving = { type: 'joint_live', board, page, at: [10, 20], doing: 'look' };

function live(may = vi.fn(async () => true)) {
  let handle: ClientMessageHandler = () => undefined;
  let time = 0;
  const publish = vi.fn(async () => undefined);
  registerJointLive({ onClientMessage: (_type: string, handler: ClientMessageHandler) => void (handle = handler), publish } as never, may, () => time);
  return { say: (what: object, inRoom = true) => handle(hamo, what as Record<string, unknown>, (room) => inRoom && room === `joint:${board}`), publish, may, later: (ms: number) => void (time += ms) };
}

describe('what a hand is doing on a board', () => {
  it('reaches the others with whose hand it is, and not that person again', async () => {
    const { say, publish } = live();
    await say(moving);
    expect(publish.mock.calls).toEqual([[`joint:${board}`, { type: 'joint_live', by: hamo.userId, page, at: [10, 20], doing: 'look', hiddenFrom: [hamo.userId] }]]);
  });

  it('may bring one of the six faces along', async () => {
    const { say, publish } = live();
    await say({ ...moving, face: '😂' });
    expect(publish.mock.calls).toEqual([[`joint:${board}`, expect.objectContaining({ by: hamo.userId, face: '😂' })]]);
  });

  it('is dropped when it is not from somebody on the board, or not of its shape', async () => {
    const { say, publish } = live();
    await say(moving, false);
    await say({ ...moving, at: [10, 99_999] });
    await say({ ...moving, doing: 'shouting' });
    await say({ ...moving, face: 'any word at all' });
    await say({ ...moving, line: { id: randomUUID(), from: 0, points: Array.from({ length: 500 }, () => 1) } });
    expect(publish).not.toHaveBeenCalled();
  });

  it('is not passed on for somebody who may not post, which is asked once a minute', async () => {
    const { say, publish, may, later } = live(vi.fn(async () => false));
    await say(moving);
    await say(moving);
    expect(may).toHaveBeenCalledTimes(1);
    expect(publish).not.toHaveBeenCalled();
    may.mockResolvedValue(true);
    later(60_001);
    await say(moving);
    expect(publish).toHaveBeenCalledTimes(1);
  });
});
