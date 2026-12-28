/**
 * What the phones open on a board hear at once (shared joint.ts `JointEvent`), over its room of the live connection.
 * Set once at start (app/community.ts); a process without the gateway, as the jobs' worker, tells nobody, and a phone
 * hears of what it missed when it next asks for the board.
 */
import { jointRoom, type JointEvent } from '@kurda/shared';
import { afterCommit, type Executor } from '../moderation/tx.js';
import type { RealtimeGateway } from '../realtime/gateway.js';

type Live = Pick<RealtimeGateway, 'publish' | 'revokeAll' | 'notifyUser'>;

let live: Live | null = null;

export function setJointNews(gateway: Live | null): void {
  live = gateway;
}

/** Tells everyone on the board once `db`'s transaction has committed; `hiddenFrom` already know. */
export function tellBoardAfter(db: Executor, boardId: string, event: JointEvent, hiddenFrom: readonly string[] = []): void {
  afterCommit(db, async () => live?.publish(jointRoom(boardId), { ...event, ...(hiddenFrom.length > 0 ? { hiddenFrom: [...hiddenFrom] } : {}) }));
}

/** Tells these people that the board is over for them, and shuts its room to them. */
export function partFromBoardAfter(db: Executor, boardId: string, userIds: readonly string[]): void {
  afterCommit(db, async () => {
    if (!live) return;
    const event: JointEvent = { type: 'joint_over' };
    await live.publish(jointRoom(boardId), { ...event, onlyFor: [...userIds] });
    await live.revokeAll(jointRoom(boardId), userIds);
  });
}
