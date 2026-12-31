/** Who may reply to and quote a post, in words: the composer's chip, the choices, and why a reader may not. */
import { DEFAULT_REPLY_RULE, isReplyRule, type ReplyRule } from '@kurda/shared';
import type { MessageKey } from '../i18n/en';
import type { Translate } from '../i18n/I18nProvider';

/** The composer's chip, which says the choice as it stands. */
export const RULE_CHIP: Record<ReplyRule, MessageKey> = {
  anyone: 'reply.chip.anyone',
  friends: 'reply.chip.friends',
  author: 'reply.chip.author',
};

/** The choices in the sheet. */
export const RULE_CHOICE: Record<ReplyRule, MessageKey> = {
  anyone: 'reply.rule.anyone',
  friends: 'reply.rule.friends',
  author: 'reply.rule.author',
};

/** Why this reader cannot reply; a post open to anyone never says so, so its author alone is the fallback. */
export function repliesClosedText(rule: ReplyRule | undefined, t: Translate): string {
  return rule === 'friends' ? t('reply.closed.friends') : t('reply.closed.author');
}

/** Why this reader cannot quote it. */
export function quoteClosedText(rule: ReplyRule | undefined, t: Translate): string {
  return rule === 'friends' ? t('quote.closed.friends') : t('quote.closed.author');
}

const ruleKey = (userId: string): string => `hevalo_reply_rule:${userId}`;

/** The writer's last choice on this device, so a new post starts where the last one did. */
export function lastReplyRule(userId: string | null): ReplyRule {
  if (!userId) return DEFAULT_REPLY_RULE;
  try {
    const kept = localStorage.getItem(ruleKey(userId));
    return isReplyRule(kept) ? kept : DEFAULT_REPLY_RULE;
  } catch {
    return DEFAULT_REPLY_RULE;
  }
}

export function keepReplyRule(userId: string | null, rule: ReplyRule): void {
  if (!userId) return;
  try {
    if (rule === DEFAULT_REPLY_RULE) localStorage.removeItem(ruleKey(userId));
    else localStorage.setItem(ruleKey(userId), rule);
  } catch {
    // Unreachable storage: the next post starts open to anyone.
  }
}
