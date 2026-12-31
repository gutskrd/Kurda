import { useCallback, useRef } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { FileReportRequest, PlayGame, ReportCategory } from '@kurda/shared';
import type { QuietPost } from '../feed/quiet';
import type { RootNavigation } from '../navigation/rootStack';
import { useNewest } from '../theme/useNewest';

/** Asking the report's pages about something, from anywhere in the app, and what came of it once they have closed. */

/**
 * What is being reported, turned into `POST /reports` by `requestFor`. A game player is named by the game and their
 * seat, never by an account id; the server maps the seat to the person (shared `FileReportRequest`).
 */
export type ReportTarget =
  | { type: 'user'; userId: string }
  | { type: 'dm_message'; messageId: string }
  | { type: 'group_message'; messageId: string }
  | { type: 'group'; groupId: string }
  | { type: 'library_post'; postId: string }
  | { type: 'library_comment'; commentId: string }
  | { type: 'image_post'; postId: string }
  | { type: 'image_comment'; commentId: string }
  | { type: 'game_player'; game: PlayGame; gameId: string; seat: number }
  | { type: 'letter'; letterId: string }
  | { type: 'roj'; rojId: string }
  | { type: 'roj_face'; faceId: string }
  | { type: 'chat_background'; backgroundId: string }
  /** What one person laid on a post being made together (shared `JointPerson.part`). */
  | { type: 'joint_part'; part: string };

export interface ReportAsk {
  target: ReportTarget;
  /** Who or what the question names ("Why are you reporting Rojda?"); left out, it says "this". */
  name?: string | null;
  /** The person behind it, for Block at the end; left out where there is no account to block. */
  blockable?: { userId: string; name: string | null } | null;
  /** The group it happened in, for Leave at the end. */
  leavable?: { groupId: string; name: string } | null;
  /** Somebody's post: it can also just not be liked, which files nothing, and its writer can be muted at the end. */
  post?: QuietPost | null;
}

/** What the reader did at the end of a report. */
interface ReportEnd {
  blocked: boolean;
  left: boolean;
}

/** Kept by the ask's id until the page it was made from is in front again. */
const ends = new Map<string, ReportEnd>();
let asks = 0;

export function endReport(id: string, end: ReportEnd): void {
  ends.set(id, end);
}

/**
 * Opens the report's pages. `onBlocked` and `onLeftGroup` run once those have closed and the asking page is in front
 * again, since only then can it close too.
 */
export function useReport(then: { onBlocked?: () => void; onLeftGroup?: () => void } = {}): (ask: ReportAsk) => void {
  const navigation = useNavigation<RootNavigation>();
  const latest = useRef(then);
  useNewest(latest, then);
  const asked = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (asked.current === null) return;
      const end = ends.get(asked.current);
      ends.delete(asked.current);
      asked.current = null;
      if (end?.blocked) latest.current.onBlocked?.();
      else if (end?.left) latest.current.onLeftGroup?.();
    }, []),
  );
  return useCallback(
    (ask) => {
      const id = String(++asks);
      asked.current = id;
      navigation.navigate('Report', { id, ask });
    },
    [navigation],
  );
}

/** The request for a target and a category; an empty note is left out. */
export function requestFor(target: ReportTarget, category: ReportCategory, note: string): FileReportRequest {
  const trimmed = note.trim();
  const base = { category, ...(trimmed ? { note: trimmed } : {}) };
  switch (target.type) {
    case 'user':
      return { ...base, targetType: 'user', targetId: target.userId };
    case 'dm_message':
    case 'group_message':
      return { ...base, targetType: target.type, targetId: target.messageId };
    case 'group':
      return { ...base, targetType: 'group', targetId: target.groupId };
    case 'library_post':
    case 'image_post':
      return { ...base, targetType: target.type, targetId: target.postId };
    case 'library_comment':
    case 'image_comment':
      return { ...base, targetType: target.type, targetId: target.commentId };
    case 'game_player':
      return { ...base, targetType: 'game_player', targetId: target.gameId, game: target.game, seat: target.seat };
    case 'letter':
      return { ...base, targetType: 'letter', targetId: target.letterId };
    case 'roj':
      return { ...base, targetType: 'roj', targetId: target.rojId };
    case 'roj_face':
      return { ...base, targetType: 'roj_face', targetId: target.faceId };
    case 'chat_background':
      return { ...base, targetType: 'chat_background', targetId: target.backgroundId };
    case 'joint_part':
      return { ...base, targetType: 'joint_part', targetId: target.part };
  }
}
