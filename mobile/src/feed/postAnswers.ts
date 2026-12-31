import { useEffect, useState } from 'react';
import type { PostPollView, ReplyRule } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import { useAuth } from '../auth/AuthContext';

/**
 * What a reader changed about a post's answers on this phone, a vote or its author's rule for replies, kept by post id
 * so every card and page showing the post agrees at once, before any list reads the post again.
 */

type Listener = () => void;
const listeners = new Set<Listener>();
/** Each poll with the account it was kept for, since a vote and what it shows are that reader's alone. */
const polls = new Map<string, { owner: string; poll: PostPollView }>();
const rules = new Map<string, ReplyRule>();

function changed(): void {
  for (const l of listeners) l();
}

/** Remembers a poll as it now stands for the reader `owner`, such as the server's answer to their vote. */
export function keepPoll(owner: string, postId: string, poll: PostPollView): void {
  polls.set(postId, { owner, poll });
  changed();
}

/** Remembers a post's new rule for who may reply. */
export function keepReplyRule(postId: string, rule: ReplyRule): void {
  rules.set(postId, rule);
  changed();
}

/** Forgets everything kept, for a test or a new account. */
export function forgetPostAnswers(): void {
  polls.clear();
  rules.clear();
  changed();
}

/**
 * The fresher of a poll as a list last read it and as kept here: the kept one while the read predates the vote or the
 * close it knows of, the read one after that, since it then carries newer counts.
 */
export function fresherPoll(read: PostPollView | null | undefined, kept: PostPollView | undefined): PostPollView | null {
  if (!read) return kept ?? null;
  if (!kept) return read;
  if (kept.mine !== null && read.mine === null) return kept;
  if (kept.ended && !read.ended) return kept;
  return read;
}

function useKept(): void {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const l = () => setVersion((v) => v + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
}

/** A post's poll as this reader should see it now; one kept for another account on this phone is not theirs to see. */
export function usePoll(postId: string, read: PostPollView | null | undefined): PostPollView | null {
  useKept();
  const { status, user } = useAuth();
  const kept = polls.get(postId);
  return fresherPoll(read, kept && status === 'signedIn' && kept.owner === user?.id ? kept.poll : undefined);
}

/** A post's rule for replies and quotes as its author last set it here, or as read. */
export function useReplyRule(postId: string, read: ReplyRule | undefined): ReplyRule | undefined {
  useKept();
  return rules.get(postId) ?? read;
}

/** `POST /library/posts/:id/poll/vote`: one vote, by the choice's place; answered with the poll as it now stands. */
export const votePoll = (client: ApiClient, postId: string, choice: number): Promise<ApiResult<{ poll: PostPollView }>> =>
  client.post(`/library/posts/${encodeURIComponent(postId)}/poll/vote`, { choice }, { repeatable: true });
