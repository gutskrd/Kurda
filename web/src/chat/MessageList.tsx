import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import {
  endsAMoment,
  groupMessages,
  isEmojiOnly,
  timeLabel,
  toggledReaction,
  type ChatMessageKind,
  type ChatQuote,
  type ChatVoice,
  type MessageReaction,
  type MessageReactionCount,
  type Threaded,
} from '@kurda/shared';
import { MessageLine } from '../reports/MessageMenu';
import { MessageQuote } from './MessageQuote';
import { ReactionChips } from './ReactionChips';
import { Avatar } from '../components/Avatar';
import { MessageBody } from '../components/GameInviteCard';
import { useLocale, useT } from '../i18n/I18nProvider';
import { SentSticker } from '../letters/Stickers';

/**
 * A chat thread shared by direct and group threads: a pill per day, runs of bubbles per sender with one face at the
 * foot of each run, and the reader's own messages on the end side in gold. Names are always read to screen readers
 * but printed only in groups (`named`) over other people's runs. The time is printed where a moment ends
 * (`endsAMoment`); other runs keep it for screen readers and on hover.
 */

interface ChatMessage extends Threaded {
  /** null for a sticker, and for a gift, a game card or a voice, which `renderBody` draws */
  body: string | null;
  kind?: ChatMessageKind;
  sticker?: string | null;
  voice?: ChatVoice | null;
  /** who wrote it */
  username?: string;
  /** the name they chose to be shown by, printed over their run in a group */
  displayName?: string | null;
  /** resolved server-side; falls back to a silhouette */
  avatarUrl?: string | null;
  /** removed: unsent by its writer, or in a group taken down by a moderator */
  deleted?: boolean;
  /** its writer took it back, rather than a moderator removing it */
  unsent?: boolean;
  /** the message it answers */
  replyTo?: ChatQuote | null;
  /** the chips under it, the reader's own marked */
  reactions?: readonly MessageReactionCount[];
  /**
   * The reader's unconfirmed message (chat/useOutbox.ts): `sending` is dimmed, `failed` says so with a retry; neither
   * gets a sent mark or read receipt.
   */
  pending?: 'sending' | 'failed';
}

export function MessageList<T extends ChatMessage>({
  messages,
  myId,
  named = false,
  renderStatus,
  onOpenProfile,
  renderBody,
  renderEvent,
  onReport,
  onRetry,
  onDiscard,
  onReact,
  onUnsend,
}: {
  /** oldest first */
  messages: readonly T[];
  myId: string | undefined;
  /** a group: other people's names are printed over their runs, since their side alone does not say who */
  named?: boolean;
  /** trailing status for your own runs, e.g. a read receipt */
  renderStatus?: (last: T) => ReactNode;
  /** open a sender's profile — makes the avatar and name the way in */
  onOpenProfile?: (userId: string, username: string) => void;
  /** Renders a gift or game card, or returns undefined for plain text; supplied by the thread, which owns card actions. */
  renderBody?: (m: T) => ReactNode | undefined;
  /** Draws an event, such as a one-tap thanks, as a line across the thread; supplied by the thread, which knows the gift. */
  renderEvent?: (m: T) => ReactNode;
  /** report someone else's message, from its options (held, right-clicked, or by keyboard) */
  onReport?: (m: T) => void;
  /** send a message that did not go once more */
  onRetry?: (m: T) => void;
  /** take a message that did not go back out of the thread */
  onDiscard?: (m: T) => void;
  /** put the reader's reaction on a message, swap it, or take it off (null); absent where the reader cannot react */
  onReact?: (m: T, emoji: MessageReaction | null) => void;
  /** take back one of the reader's own messages, once they have confirmed */
  onUnsend?: (m: T) => void;
}): React.JSX.Element {
  const locale = useLocale();
  const t = useT();
  const fresh = useFreshMessages(messages, myId);
  // The locale names weekdays and months, which `toLocaleDateString` would otherwise take from the browser.
  const sections = groupMessages(messages, new Date(), {
    locale,
    today: t('chat.day.today'),
    yesterday: t('chat.day.yesterday'),
    earlier: t('chat.day.earlier'),
  });

  return (
    <>
      {sections.map((section) => (
        // Each day in its own box, so its sticky date leaves with it rather than piling up under the next day's.
        <section key={section.day} className="chat-day-group">
          <div className="chat-day" role="separator">
            <span>{section.label}</span>
          </div>

          {section.runs.map((run, at) => {
            // something done with one tap, not written: a quiet line across the thread, never a bubble
            if (run.event) {
              const m = run.messages[0]!;
              return (
                <div key={m.id} className={`chat-event${fresh.has(m.id) ? ' is-arriving' : ''}`} title={timeLabel(m.createdAt, locale) || undefined}>
                  {renderEvent?.(m) ?? <MessageBody body={m.body ?? ''} />}
                </div>
              );
            }
            const mine = run.senderId === myId;
            const first = run.messages[0]!;
            const last = run.messages[run.messages.length - 1]!;
            const name = mine ? t('chat.you') : (first.displayName?.trim() || first.username || t('chat.someone'));
            // the time is printed where a moment ends; a run that is still going out, or did not go, says that instead
            const timed = endsAMoment(section.runs, at);

            return (
              <div key={first.id} className={`chat-run${mine ? ' mine' : ''}${timed && !last.pending ? ' has-meta' : ''}`}>
                {/* one face per burst, at the foot of it */}
                {!mine &&
                  (onOpenProfile ? (
                    <button
                      type="button"
                      className="chat-run-avatar"
                      onClick={() => onOpenProfile(run.senderId, first.username ?? name)}
                      aria-label={t('chat.profileOf', { name })}
                    >
                      <Avatar url={first.avatarUrl} glyphSize={18} />
                    </button>
                  ) : (
                    <span className="chat-run-avatar">
                      <Avatar url={first.avatarUrl} glyphSize={18} />
                    </span>
                  ))}

                <div className="chat-run-body">
                  <span className={`chat-run-author${named && !mine ? '' : ' sr-only'}`}>{name}</span>

                  {run.messages.map((m, i) => {
                    const words = !m.kind || m.kind === 'text' ? (m.body ?? null) : null;
                    const isLast = i === run.messages.length - 1;
                    const bubble = (
                      <div
                        key={m.id}
                        className={`bubble${mine ? ' mine' : ''}${i === 0 ? ' is-first' : ''}${isLast ? ' is-last bubble-tail' : ''}${
                          m.deleted || !m.kind || m.kind === 'text' ? '' : m.kind === 'sticker' ? ' is-sticker' : m.kind === 'voice' ? ' is-voice' : ' is-card'
                        }${!m.deleted && isEmojiOnly(words) ? ' is-emoji' : ''}${m.deleted ? ' is-removed' : ''}${m.pending ? ` is-${m.pending}` : ''}${
                          fresh.has(m.id) ? ' is-arriving' : ''
                        }`}
                        title={timeLabel(m.createdAt, locale) || undefined}
                      >
                        {m.deleted ? (
                          <em>{m.unsent ? (mine ? t('chat.unsentMine') : t('chat.unsentTheirs')) : t('chat.messageDeleted')}</em>
                        ) : (
                          <>
                            {m.replyTo ? <MessageQuote quote={m.replyTo} myId={myId} /> : null}
                            {m.kind === 'sticker' ? <SentSticker kind={m.sticker} /> : (renderBody?.(m) ?? <MessageBody body={m.body ?? ''} />)}
                          </>
                        )}
                      </div>
                    );
                    // not sent yet, or not sent at all: only its words, and for one that failed, what can be done about it
                    if (m.pending) {
                      return (
                        <Fragment key={m.id}>
                          {bubble}
                          {m.pending === 'failed' && (
                            <p className="chat-unsent" role="status">
                              <span>{t('chat.notSent')}</span>
                              {onRetry && (
                                <button type="button" className="link-btn" onClick={() => onRetry(m)}>
                                  {t('common.retry')}
                                </button>
                              )}
                              {onDiscard && (
                                <button type="button" className="link-btn" onClick={() => onDiscard(m)}>
                                  {t('common.cancel')}
                                </button>
                              )}
                            </p>
                          )}
                        </Fragment>
                      );
                    }
                    // held, right-clicked or reached by keyboard: react, copy its words, unsend your own, report someone else's
                    if (m.deleted) return bubble;
                    const report = onReport && !mine ? () => onReport(m) : undefined;
                    const react = onReact ? (emoji: MessageReaction | null) => onReact(m, emoji) : undefined;
                    // words, stickers and voices can be taken back; a gift or a game card stays what it was
                    const unsend = onUnsend && mine && (!m.kind || m.kind === 'text' || m.kind === 'sticker' || m.kind === 'voice') ? () => onUnsend(m) : undefined;
                    return (
                      <Fragment key={m.id}>
                        <MessageLine
                          label={mine ? t('chat.messageOptions') : t('report.messageMenu', { name })}
                          onReport={report}
                          copyText={words}
                          mine={mine}
                          reactions={m.reactions}
                          onReact={react}
                          onUnsend={unsend}
                        >
                          {bubble}
                        </MessageLine>
                        <ReactionChips
                          reactions={m.reactions ?? []}
                          mine={mine}
                          onToggle={react ? (emoji) => react(toggledReaction(m.reactions, emoji)) : undefined}
                        />
                      </Fragment>
                    );
                  })}

                  {/* one timestamp per burst — on every bubble it becomes noise. A burst whose last message
                      is still on its way says that instead; one that did not go has said so under itself */}
                  {last.pending === 'sending' ? (
                    <div className="chat-run-meta" role="status">
                      {t('chat.sending')}
                    </div>
                  ) : (
                    !last.pending && (
                      <div className={`chat-run-meta${timed ? '' : ' sr-only'}`}>
                        <time dateTime={last.createdAt}>{timeLabel(last.createdAt, locale)}</time>
                        {/* nothing to have read once it is unsent */}
                        {mine && !last.deleted && renderStatus?.(last)}
                      </div>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}

/**
 * The messages that arrived while the thread was open, which rise in as they come (styles/motion.css): one you have
 * just written, and one someone else sent. What the thread opened with, older history loaded above, and your message
 * coming back confirmed (a new id for a bubble already shown) just appear. A bubble keeps its mark, so a draw in the
 * middle of its rise does not cut it short; the animation plays only as it first appears.
 */
function useFreshMessages(messages: readonly ChatMessage[], myId: string | undefined): ReadonlySet<string> {
  const known = useRef<Set<string> | null>(null);
  const arrived = useRef(new Set<string>());
  if (known.current === null && messages.length > 0) known.current = new Set(messages.map((m) => m.id));
  const seen = known.current;
  if (seen) {
    let lastSeen = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (seen.has(messages[i]!.id)) {
        lastSeen = i;
        break;
      }
    }
    messages.forEach((m, i) => {
      if (i > lastSeen && !seen.has(m.id) && (m.pending || m.senderId !== myId)) arrived.current.add(m.id);
    });
  }
  useEffect(() => {
    for (const m of messages) known.current?.add(m.id);
  });
  return arrived.current;
}
