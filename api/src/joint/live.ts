/**
 * What moves on a board while a hand is on it (shared joint.ts `JointLive`): where everybody is, the line under each pen,
 * a thing being carried. It is passed on to the others with the board open and kept nowhere; what counts is sent as a
 * change when the finger lifts (joint/service.ts). A connection is heard only once it was let into the board's room, which
 * opening the board does, and leaving it or a block undoes at once. Who may not post, because of a sanction, a hold or a
 * parent's switch, is not passed on either; that is asked once a minute for somebody drawing, not of every message.
 */
import { z } from 'zod';
import {
  DRAW_TOOLS, JOINT_DOING, JOINT_LIVE_POINTS, PAINTS, PAPER_H, PAPER_W, PHOTO_SIZES, ROJ_REACTIONS, STICKER_SIZES, jointRoom,
  type JointEvent, type JointLive,
} from '@kurda/shared';
import { mayType } from '../chat/typing.js';
import { lowerUuid } from '../http/ids.js';
import { assertUnrestricted } from '../moderation/restrictions.js';
import type { Executor } from '../moderation/tx.js';
import { parentalAllows } from '../parental/supervision.js';
import { readSession } from '../plugins/auth.js';
import type { RealtimeGateway, SessionRef } from '../realtime/gateway.js';

const x = z.number().min(0).max(PAPER_W);
const y = z.number().min(0).max(PAPER_H);

const liveMessage = z.object({
  board: lowerUuid(),
  page: lowerUuid(),
  at: z.tuple([x, y]).optional(),
  doing: z.enum(JOINT_DOING),
  line: z
    .object({
      id: lowerUuid(),
      from: z.number().int().min(0).max(100_000),
      points: z.array(z.number().min(0).max(PAPER_H)).max(JOINT_LIVE_POINTS),
      look: z.object({ tool: z.enum(DRAW_TOOLS), color: z.enum(PAINTS), width: z.number().min(1).max(100) }).optional(),
    })
    .optional(),
  held: z.object({ id: lowerUuid(), x, y, size: z.number().min(STICKER_SIZES[0]).max(PHOTO_SIZES[1]).optional(), turn: z.number().min(-180).max(180) }).optional(),
  face: z.enum(ROJ_REACTIONS).optional(),
  hello: z.literal(true).optional(),
  bye: z.literal(true).optional(),
});

/** How long an answer to "may this person post?" is good for. */
const ASKED_AGAIN_MS = 60_000;
/** Answers kept at most; past it the old ones go. */
const ANSWERS_MAX = 5000;

/** Whether the person behind a session may post now, by what the routes ask of them. */
export async function mayDraw(db: Executor, { userId, familyId }: SessionRef): Promise<boolean> {
  if (!mayType(await readSession(db, userId, familyId))) return false;
  if (!(await parentalAllows(db, userId, 'posts'))) return false;
  return assertUnrestricted(db, userId, 'post').then(
    () => true,
    () => false,
  );
}

/** Passes on what somebody's hand is doing; one that is malformed, or not from somebody on the board, is dropped unanswered. */
export function registerJointLive(
  realtime: Pick<RealtimeGateway, 'onClientMessage' | 'publish'>,
  may: (session: SessionRef) => Promise<boolean>,
  now: () => number = Date.now,
): void {
  const answers = new Map<string, { until: number; may: Promise<boolean> }>();
  const allowed = (session: SessionRef): Promise<boolean> => {
    const key = `${session.userId}:${session.familyId}`;
    const known = answers.get(key);
    if (known && known.until > now()) return known.may;
    if (answers.size >= ANSWERS_MAX) for (const [k, a] of answers) if (a.until <= now()) answers.delete(k);
    const answer = { until: now() + ASKED_AGAIN_MS, may: may(session).catch(() => false) };
    answers.set(key, answer);
    return answer.may;
  };
  realtime.onClientMessage('joint_live', async (session, payload, inRoom) => {
    const parsed = liveMessage.safeParse(payload);
    if (!parsed.success) return;
    const { board, ...live } = parsed.data;
    if (!inRoom(jointRoom(board)) || !(await allowed(session))) return;
    const event: JointEvent = { type: 'joint_live', by: session.userId, ...(live satisfies JointLive) };
    await realtime.publish(jointRoom(board), { ...event, hiddenFrom: [session.userId] });
  });
}
