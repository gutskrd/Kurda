import { createContext, useContext, useEffect, useState } from 'react';
import { holdsAnything, type CaseDetail, type CaseMediaItem, type CopyrightCaseInfo, type CopyrightNoticeView, type EvidenceMessage, type EvidenceSnapshot } from '@kurda/shared';
import { caseEvidenceImagePath, useApiImage } from '../apiImage';
import { GAME_DIALECT_NAME } from '../gameContent';
import { isSnapshot, mediaKind, noticeFields, noticeStatusName, noticeStatusTone, noticeTargetText, notifierRoleName, targetName } from '../moderation';
import { Badge, Banner, Button, Icon, Section, Time, UserLink, useDialogs } from '../ui';
import { LetterPaperEvidence } from './CaseLetter';
import { Recording } from './Recording';

/**
 * What was reported, as the server froze it at the report: the post or message with its pictures, the chat around it,
 * the game and its seats. Pictures are not fetched until the moderator chooses to look, since a controlled reveal
 * lowers the harm of looking; anything that may be child abuse material asks first and warns not to share it.
 */
export function Evidence({ detail, sensitive }: { detail: CaseDetail; sensitive: boolean }): React.JSX.Element {
  const snapshots = detail.reports.map((r) => r.evidence).filter(isSnapshot);
  const first = snapshots[0] ?? null;
  // The same thing captured again later, changed in between: say so.
  const changed = snapshots.some((s) => first && (s.text !== first.text || s.caption !== first.caption || s.title !== first.title));
  const automated = detail.case.evidence as Record<string, unknown>;
  // An automatic flag keeps its capture under `snapshot`; a report's case is the capture itself.
  const ownSnapshot = isSnapshot(automated);
  const autoSnapshot = isSnapshot(automated.snapshot) ? automated.snapshot : ownSnapshot ? automated : null;
  const legacy = !first && detail.reports.some((r) => (r.evidence as { legacy?: unknown }).legacy === true);
  const shown = first ?? autoSnapshot;
  const keysShown = new Set(shown ? [...shown.mediaKeys, ...(shown.pictures ?? []).map((p) => p.mediaKey)] : []);
  const otherMedia = detail.media.filter((m) => !keysShown.has(m.key));
  const autoFacts = ownSnapshot ? [] : automatedFacts(automated);

  return (
    <Section title="What was reported" className="case-evidence">
      {shown ? (
        <Snapshot snapshot={shown} media={detail.media} sensitive={sensitive} flagged={!first && !!autoSnapshot} />
      ) : legacy ? (
        <p className="section-text">
          This came from an older version of the app, which kept no copy of the content. The reporters’ words and the automatic
          summary are all there is.
        </p>
      ) : detail.media.length === 0 && autoFacts.length === 0 ? (
        <p className="section-text">No content was captured for this case: it is about the account itself.</p>
      ) : null}
      {changed && (
        <p className="note tone-warn">
          The content changed between reports. Each report below keeps what it captured.
        </p>
      )}
      {otherMedia.length > 0 && (
        <div className="evidence-media">
          {otherMedia.map((m) => (
            <MediaItem key={m.key} item={m} alt={null} sensitive={sensitive} />
          ))}
        </div>
      )}
      {autoFacts.length > 0 && (
        <>
          <h3 className="drawer-sub">What the automatic check recorded</h3>
          <dl className="facts">
            {autoFacts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Section>
  );
}

/** An automated feed's own record, minus what is shown as content already (the snapshot, the file). */
function automatedFacts(evidence: Record<string, unknown>): Array<{ label: string; value: string }> {
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(evidence)) {
    if (k === 'snapshot' || k === 'mediaKey' || k === 'audio') continue;
    rest[k] = typeof v === 'number' && /score|confidence/i.test(k) && v >= 0 && v <= 1 ? `${Math.round(v * 100)}%` : v;
  }
  return noticeFields(rest);
}

/** Letters, private messages and what friends share, which only someone it reached or an automatic check brings to a case. */
const PRIVATE_TARGETS: ReadonlySet<string> = new Set(['letter', 'dm_message', 'group_message', 'roj', 'roj_face', 'chat_background', 'joint_part']);

/**
 * One captured thing: who, when, what it said, its pictures, and what was around it. An automatic flag on a letter or
 * private message (`flagged`) holds the flagged one alone, and says so.
 */
export function Snapshot({
  snapshot: s,
  media,
  sensitive,
  flagged = false,
}: {
  snapshot: EvidenceSnapshot;
  media: CaseMediaItem[];
  sensitive: boolean;
  flagged?: boolean;
}): React.JSX.Element {
  const byKey = new Map(media.map((m) => [m.key, m]));
  const pictures = s.pictures ?? s.mediaKeys.map((k) => ({ mediaKey: k, altText: null }));
  // Of a post made together each picture and each voice stands with whose it is.
  const parts = s.parts ?? [];
  const laid = new Set(parts.flatMap((part) => [...(part.pictures ?? []), ...(part.voice ? [part.voice] : [])]));
  const loose = pictures.filter((p) => !laid.has(p.mediaKey));
  // What was sent besides its pictures: the voice on a post.
  const others = s.pictures ? s.mediaKeys.filter((k) => !laid.has(k) && !pictures.some((p) => p.mediaKey === k)) : [];
  // A plain text message says nothing by being one, nor a post by being neither a story nor a meme.
  const extra = (s.extra ? noticeFields(s.extra) : [])
    .filter((f) => f.value !== 'No' && !(f.label === 'Kind' && f.value === 'text') && !(f.label === 'Post type' && f.value === 'gotin'))
    .map((f) => (f.label === 'Language' ? { ...f, value: GAME_DIALECT_NAME[f.value as keyof typeof GAME_DIALECT_NAME] ?? f.value } : f));
  const [all, setAll] = useState<boolean | null>(null);
  const show = (key: string, alt: string | null): React.JSX.Element => (
    <MediaItem key={key} item={byKey.get(key) ?? { key, url: null, contentType: null, quarantine: null }} alt={alt} sensitive={sensitive} open={all} />
  );
  // What may be the worst there is stays one deliberate look at a time.
  const together = pictures.length > 1 && !sensitive && !pictures.some((p) => byKey.get(p.mediaKey)?.quarantine);
  return (
    <div className="snapshot">
      <div className="snapshot-head">
        <Badge>{targetName(s.targetType)}</Badge>
        {s.author && (
          <span>
            by <UserLink user={s.author} />
          </span>
        )}
        {s.createdAt && (
          <span className="subtle">
            posted <Time value={s.createdAt} />
          </span>
        )}
        {s.editedAt && (
          <span className="subtle">
            edited <Time value={s.editedAt} />
          </span>
        )}
        {s.status && s.status !== 'published' && <Badge tone="warn">{s.status}</Badge>}
        <span className="subtle">
          captured <Time value={s.capturedAt} />
        </span>
      </div>
      {s.group && (
        <p className="snapshot-where">
          In the group <strong dir="auto">{s.group.name}</strong>
          {s.group.privacy ? ` (${s.group.privacy})` : ''}
        </p>
      )}
      {s.title && (
        <h3 className="snapshot-title" dir="auto">
          {s.title}
        </h3>
      )}
      {s.text && (
        <blockquote className="snapshot-text" dir="auto">
          {s.text}
        </blockquote>
      )}
      {others.length > 0 && <div className="evidence-media">{others.map((k) => show(k, null))}</div>}
      {/* A letter is its words and the paper they are on: its drawing and its notes are part of what was reported. */}
      {s.targetType === 'letter' && 'decor' in s && <LetterPaperEvidence raw={s.decor} sensitive={sensitive} />}
      {/* So is a post's, whose words stand on paper unless it has pictures. */}
      {(s.targetType === 'library_post' || s.targetType === 'joint_part') && parts.length === 0 && s.decor && (pictures.length === 0 || holdsAnything(s.decor)) && <LetterPaperEvidence raw={s.decor} sensitive={sensitive} />}
      {parts.map((part) => (
        <section key={part.id} aria-label={`What @${part.username} added`}>
          <h3 className="drawer-sub">
            What <UserLink user={part} /> added
          </h3>
          <LetterPaperEvidence raw={part.decor} sensitive={sensitive} />
          {part.voice && <div className="evidence-media">{show(part.voice, null)}</div>}
          {part.pictures?.length > 0 && <div className="evidence-media">{part.pictures.map((k) => show(k, null))}</div>}
        </section>
      ))}
      {s.caption && (
        <p className="snapshot-caption" dir="auto">
          <span className="subtle">Caption: </span>
          {s.caption}
        </p>
      )}
      {together && (
        <Button icon={all ? 'eyeOff' : 'eye'} onClick={() => setAll(!all)}>
          {all ? 'Hide them all' : `Show all ${pictures.length} pictures`}
        </Button>
      )}
      {loose.length > 0 && <div className="evidence-media">{loose.map((p) => show(p.mediaKey, p.altText))}</div>}
      {s.context && s.context.length > 0 && <ChatContext messages={s.context} letters={s.targetType === 'letter'} />}
      {flagged && PRIVATE_TARGETS.has(s.targetType) && (!s.context || s.context.length === 0) && (
        <p className="note">
          {s.targetType === 'roj' || s.targetType === 'roj_face'
            ? 'An automatic check flagged this one alone. It was shared with friends only, and nobody reported it.'
            : `An automatic check flagged this one alone. Nobody in the conversation reported it, so the ${s.targetType === 'letter' ? 'letters' : 'messages'} around it are not shown.`}
        </p>
      )}
      {s.game && (
        <div className="snapshot-game">
          <p>
            Game: <strong>{s.game.game}</strong>
            {s.game.status ? <span className="subtle"> · {s.game.status}</span> : null}
          </p>
          <ul className="plain-list">
            {s.game.players.map((p) => (
              <li key={p.seat} className={p.seat === s.game!.seat ? 'is-reported' : undefined}>
                Player {p.seat}: <UserLink user={{ id: p.userId, username: p.username }} />
                {p.seat === s.game!.seat && <Badge tone="bad">Reported</Badge>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {extra.length > 0 && (
        <dl className="facts snapshot-extra">
          {extra.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/**
 * The conversation around a reported message or letter, the reported one marked: the few before and after it, kept
 * so the report can be judged, and never reported themselves.
 */
function ChatContext({ messages, letters }: { messages: EvidenceMessage[]; letters: boolean }): React.JSX.Element {
  const others = messages.filter((m) => !m.reported).length;
  return (
    <div className="chat-context">
      <h3 className="drawer-sub">{letters ? 'The letters around it' : 'The conversation around it'}</h3>
      {others > 0 && (
        <p className="section-text subtle">
          {others === 1 ? 'One other' : `${others} others`} from the same {letters ? 'correspondence' : 'conversation'}, kept with the report so it
          can be judged. Only the one marked was reported.
        </p>
      )}
      <ol className="chat-lines">
        {messages.map((m) => (
          <li key={m.id} className={`chat-line${m.reported ? ' is-reported' : ''}`} aria-current={m.reported ? 'true' : undefined}>
            <div className="chat-line-head">
              {m.senderId ? <UserLink user={{ id: m.senderId, username: m.username }} /> : <span className="subtle">Deleted account</span>}
              <Time value={m.createdAt} mode="absolute" />
              {m.reported ? <Badge tone="bad">{letters ? 'Reported letter' : 'Reported message'}</Badge> : <Badge>Context</Badge>}
            </div>
            <div className="chat-line-body" dir="auto">
              {m.body ?? <span className="subtle">{m.kind === 'text' ? 'No text' : `A ${m.kind.replace(/_/g, ' ')}`}</span>}
            </div>
            {/* A letter's notes are words like its body; its drawing is shown only on the letter reported. */}
            {(m.drawn || (m.notes && m.notes.length > 0)) && (
              <ul className="chat-line-notes">
                {m.drawn && (
                  <li>
                    <Badge>Drawn on</Badge>
                  </li>
                )}
                {(m.notes ?? []).map((note, i) => (
                  <li key={i} dir="auto">
                    <span className="subtle">Note: </span>
                    {note}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The case whose evidence is on screen, for fetching its pictures through the API rather than by a storage link. */
export const EvidenceCaseId = createContext<string | null>(null);

/** A picture hidden and not downloaded until revealed, a voice clip, or a gone file; links are signed for five minutes. */
export function MediaItem({
  item,
  alt,
  sensitive,
  open = null,
}: {
  item: CaseMediaItem;
  alt: string | null;
  sensitive: boolean;
  /** Shown or hidden together with the others; null leaves each picture to its own button. */
  open?: boolean | null;
}): React.JSX.Element {
  const [shown, setShown] = useState(false);
  const dialogs = useDialogs();
  const kind = mediaKind(item);
  const thing = kind === 'video' ? 'video' : 'picture';
  const quarantined = item.quarantine !== null;
  const caseId = useContext(EvidenceCaseId);
  // Through the API once it serves case pictures: a local copy, never a storage address the image policy would refuse.
  const apiPath = kind !== 'file' && caseId ? caseEvidenceImagePath(caseId, item.key) : null;
  const image = useApiImage(apiPath, 'moderation');
  const src = apiPath ? image.src : shown ? item.url : null;
  const { show: fetchIt, hide: putAway } = image;
  useEffect(() => {
    if (open === null || kind !== 'image') return;
    setShown(open);
    if (open) void fetchIt();
    else putAway();
  }, [open, kind, fetchIt, putAway]);

  if (!item.url && !apiPath) {
    return (
      <div className="media-item is-missing">
        <Icon name="alert" />
        <span>
          {quarantined ? 'Held in private evidence storage; no link can be made here.' : 'This file is no longer stored, or storage is not set up here.'}
        </span>
      </div>
    );
  }

  if (kind === 'audio') {
    return (
      <div className="media-item is-audio">
        <Recording
          source={{
            src: apiPath ? image.src : item.url,
            busy: image.busy,
            error: image.error,
            show: image.show,
            failed: () => image.failed('It didn’t load. Press play to fetch it once more.'),
          }}
          sound={item.sound}
          label="The reported recording"
        />
      </div>
    );
  }

  if (kind === 'file') {
    return (
      <div className="media-item is-file">
        <Icon name="code" />
        <span className="mono">{item.key}</span>
      </div>
    );
  }

  async function reveal(): Promise<void> {
    if (sensitive || quarantined) {
      const yes = await dialogs.confirm({
        title: `Show this ${thing}?`,
        body: 'It may be child sexual abuse material. Look only as much as you need to decide. Never download, forward or screenshot it — the CSAM action keeps the evidence for the report.',
        confirmLabel: 'Show it',
        tone: 'danger',
      });
      if (!yes) return;
    }
    if (apiPath) await image.show();
    else setShown(true);
  }

  const hide = (): void => (apiPath ? image.hide() : setShown(false));

  return (
    <figure className={`media-item is-image${src ? ' is-shown' : ''}`}>
      <div className="media-frame">
        {src ? (
          // Only now is the file requested: before the reveal it is not on this device at all, not even in the cache.
          kind === 'video' ? <video src={src} aria-label="The reported video" controls autoPlay playsInline /> : <img src={src} alt={alt ?? 'The reported picture'} draggable={false} referrerPolicy="no-referrer" />
        ) : (
          <>
            <span className="media-hidden" aria-hidden="true">
              <Icon name="eyeOff" size={28} />
            </span>
            <button type="button" className="media-reveal" onClick={() => void reveal()} disabled={image.busy}>
              <Icon name={kind === 'video' ? 'play' : 'eye'} />
              {kind === 'video' ? 'Play video' : 'Show picture'}
            </button>
          </>
        )}
      </div>
      <figcaption>
        {kind === 'image' && (alt ? <span dir="auto">Alt text: {alt}</span> : <span className="subtle">No alt text</span>)}
        {quarantined && <Badge tone="warn">Preserved as evidence</Badge>}
        {image.error && (
          <span className="field-error" role="alert">
            {image.error}
          </span>
        )}
        {src && (
          <button type="button" className="ghost media-hide" onClick={hide}>
            <Icon name="eyeOff" size={18} />
            Hide again
          </button>
        )}
      </figcaption>
    </figure>
  );
}

/**
 * The copyright notices behind the case with every field and any counter-notice, and the person's confirmed strikes:
 * three in a year and the repeat-infringer policy suggests closing the account, which the admin decides.
 */
export function CopyrightPanel({ info }: { info: CopyrightCaseInfo }): React.JSX.Element {
  const strikes = info.strikes;
  return (
    <Section
      title={info.notices.length > 1 ? 'Copyright notices' : 'Copyright notice'}
      description="What the person claiming the rights sent us, field by field, and any answer from the uploader."
      className="case-copyright"
    >
      {strikes?.terminationSuggested && (
        <Banner tone="bad" title="Repeat infringer">
          {strikes.count} confirmed copyright decisions in {strikes.windowDays} days. The Terms say an account with {strikes.threshold} is closed; that is your call.
        </Banner>
      )}
      {info.notices.length === 0 ? (
        <p className="section-text">No formal notice: this case is about copyright from a member’s report.</p>
      ) : (
        info.notices.map((n) => <CopyrightNotice key={n.id} notice={n} />)
      )}
      {strikes && (
        <p className="section-text">
          Strikes: {strikes.count} of {strikes.threshold} in {strikes.windowDays} days
          {strikes.caseIds.length > 0 && (
            <>
              {' '}
              (
              {strikes.caseIds.map((id, i) => (
                <span key={id}>
                  {i > 0 && ', '}
                  <a href={`#/moderation/${encodeURIComponent(id)}`}>{id.slice(0, 8)}</a>
                </span>
              ))}
              )
            </>
          )}
          .
        </p>
      )}
    </Section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div>
      <dt>{label}</dt>
      <dd dir="auto">{children}</dd>
    </div>
  );
}

const yesNo = (v: boolean): string => (v ? 'Yes' : 'No');

function CopyrightNotice({ notice: n }: { notice: CopyrightNoticeView }): React.JSX.Element {
  const c = n.counterNotice;
  return (
    <div className="copyright-notice">
      <h3 className="drawer-sub">
        {n.reference} <Badge tone={noticeStatusTone(n.status)}>{noticeStatusName(n.status)}</Badge>
      </h3>
      <dl className="facts">
        <Fact label="Received">
          <Time value={n.receivedAt} mode="absolute" />
        </Fact>
        <Fact label="Name">{n.notifier.name}</Fact>
        <Fact label="Sent by">{notifierRoleName(n.notifier.role)}</Fact>
        {n.notifier.rightsHolder && <Fact label="Rights holder">{n.notifier.rightsHolder}</Fact>}
        <Fact label="Email">{n.notifier.email}</Fact>
        <Fact label="Address">{n.notifier.address}</Fact>
        {n.notifier.phone && <Fact label="Phone">{n.notifier.phone}</Fact>}
        <Fact label="The work">{n.work}</Fact>
        {n.workUrl && <Fact label="Where the original is">{n.workUrl}</Fact>}
        <Fact label="Link to the post">{n.contentUrl}</Fact>
        <Fact label="Read as">{noticeTargetText(n.target, n.targetFound)}</Fact>
        <Fact label="Why it infringes">{n.explanation}</Fact>
        <Fact label="Good faith statement">{yesNo(n.goodFaith)}</Fact>
        <Fact label="Accurate, under penalty of perjury">{yesNo(n.accurate)}</Fact>
        <Fact label="Signature">{n.notifier.signature}</Fact>
        <Fact label="Language">{n.notifier.locale}</Fact>
        <Fact label="Receipt emailed">
          <Time value={n.receiptSentAt} mode="absolute" />
        </Fact>
        <Fact label="Outcome emailed">
          <Time value={n.outcomeSentAt} mode="absolute" />
        </Fact>
      </dl>
      {c && (
        <>
          <h4 className="drawer-sub">Counter-notice from the uploader</h4>
          <dl className="facts">
            <Fact label="Received">
              <Time value={c.createdAt} mode="absolute" />
            </Fact>
            <Fact label="Name">{c.name}</Fact>
            <Fact label="Email">{c.email}</Fact>
            <Fact label="Address">{c.address}</Fact>
            {c.phone && <Fact label="Phone">{c.phone}</Fact>}
            <Fact label="Why the removal was a mistake">{c.statement}</Fact>
            <Fact label="Good faith, under penalty of perjury">{yesNo(c.goodFaith)}</Fact>
            <Fact label="Consents to the court and to service">{yesNo(c.consent)}</Fact>
            <Fact label="Signature">{c.signature}</Fact>
            <Fact label="Copy sent to the notifier">
              <Time value={c.forwardedAt} mode="absolute" />
            </Fact>
            <Fact label="Can be put back from">
              <Time value={c.restoreNotBefore} mode="date" />
            </Fact>
          </dl>
        </>
      )}
    </div>
  );
}
