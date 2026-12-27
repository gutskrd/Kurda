import type { AgeBadge, CaseDetail, CaseReportView, CaseSanctionView, CaseSubjectView } from '@kurda/shared';
import { categoryName, isSnapshot, sanctionName, sanctionPeriod, statusName, statusTone, targetName } from '../moderation';
import { sanctionLength } from '../safetyRecord';
import { Badge, Button, Section, Time, UserLink, absoluteTime, duration } from '../ui';
import { Snapshot } from './CaseEvidence';
import { PersonCard, RecordFigures } from './PersonRecord';

/** "Minor", "Adult", "Age not given" — whether a child is involved changes what may be done. */
export function AgeTag({ age }: { age: AgeBadge }): React.JSX.Element {
  if (age === 'minor') return <Badge tone="warn">Minor</Badge>;
  if (age === 'adult') return <Badge>Adult</Badge>;
  return <Badge title="No birth year on the account">Age not given</Badge>;
}

/**
 * How a linked account is linked ("same device", "same network · 3 days"), explained on hover. A network counts only
 * when both were seen on it within two days and few others used it: a household, not a carrier.
 */
export function LinkedVia({ link }: { link: CaseSubjectView['linkedAccounts'][number] }): React.JSX.Element {
  const last = absoluteTime(new Date(link.lastSeenTogether));
  if (link.via === 'device') {
    return (
      <span className="subtle" title={`Signed up or signed in with the same device. Last: ${last}.`}>
        same device
      </span>
    );
  }
  const days = `${link.days} ${link.days === 1 ? 'day' : 'days'}`;
  return (
    <span
      className="subtle"
      title={`Seen on the same network within 48 hours of each other on ${days}, last ${last}, while few other accounts used it: often one household or a small office. Busy networks — mobile carriers, schools, cafés, VPNs — never count.`}
    >
      same network · {days}
    </span>
  );
}

/** "Account 3 days old" — a brand-new account weighs differently. */
export function AccountAge({ createdAt }: { createdAt: string }): React.JSX.Element {
  const seconds = (Date.now() - new Date(createdAt).getTime()) / 1000;
  return <span className="subtle">Account {seconds < 86_400 * 2 ? `${duration(seconds)} old` : `${Math.round(seconds / 86_400)} days old`}</span>;
}

export function SanctionLine({
  s,
  who,
  actions,
  link,
}: {
  s: CaseSanctionView;
  who?: React.ReactNode;
  actions?: React.ReactNode;
  /** After the dates: where it came from ("Open the case"). */
  link?: React.ReactNode;
}): React.JSX.Element {
  return (
    <li className="sanction-line">
      {actions && <div className="sanction-line-actions">{actions}</div>}
      <div className="sanction-line-head">
        <strong>{sanctionName(s.kind)}</strong>
        {who}
        <span className="subtle">{categoryName(s.policy)}</span>
        {s.zeroTolerance && <Badge tone="bad">Zero tolerance</Badge>}
        {s.pendingApproval && <Badge tone="warn">Waiting for a second admin</Badge>}
        {s.singleApproved && <Badge title="Only one moderator could act; nobody else confirmed it">Single-approved</Badge>}
        {s.active && !s.pendingApproval && lasts(s) && <Badge tone="bad">In force</Badge>}
      </div>
      <div className="cell-sub">
        {/* A warning or a removal happens once: its day is the whole story. */}
        {!lasts(s) && !s.revokedAt ? (
          <>
            Given <Time value={s.createdAt} />
          </>
        ) : (
          <>
            {sanctionLength(s) && <strong>{sanctionLength(s)}</strong>}
            {sanctionLength(s) && ' · '}
            {sanctionPeriod(s)} · given <Time value={s.createdAt} />
          </>
        )}
        {s.revokeReason ? ` · lifted: ${s.revokeReason}` : ''}
        {link && <> · {link}</>}
      </div>
      {s.statement && (
        <details className="sanction-statement">
          <summary>What they were told</summary>
          <p dir="auto">{s.statement}</p>
        </details>
      )}
    </li>
  );
}

/** A warning or a removal is over once given; the others hold for a time. */
const lasts = (s: CaseSanctionView): boolean => s.kind !== 'warning' && s.kind !== 'content_removal';

/** Up to this many earlier sanctions stand open; a longer list is opened by its line. */
const FEW = 3;

const REPORT_OUTCOME: Readonly<Record<string, string>> = { open: 'Waiting', actioned: 'Led to action', no_violation: 'No rule broken' };

/**
 * The reported person: their picture, name and words, their record in figures, what is in force, everything before, and
 * the accounts that share a device or a network with theirs.
 */
export function SubjectPanel({
  subject,
  onSanction,
  canAct,
  selfHarm = false,
}: {
  subject: NonNullable<CaseDetail['subject']>;
  onSanction: () => void;
  canAct: boolean;
  /** Someone who may hurt themselves gets a caring message, never a sanction. */
  selfHarm?: boolean;
}): React.JSX.Element {
  const now = subject.activeSanctions.filter(lasts);
  const before = [...subject.activeSanctions.filter((s) => !lasts(s)), ...subject.pastSanctions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Section
      title="Reported person"
      className="person-panel"
      actions={
        canAct ? (
          <Button icon="plus" onClick={onSanction}>
            {selfHarm ? 'Send a caring message' : 'Sanction this person'}
          </Button>
        ) : undefined
      }
    >
      <PersonCard person={subject}>
        <UserLink user={subject} minor={subject.age === 'minor'} />
        {subject.age !== 'minor' && <AgeTag age={subject.age} />}
        <AccountAge createdAt={subject.accountCreatedAt} />
      </PersonCard>

      <h3 className="drawer-sub">Before this case</h3>
      <RecordFigures record={subject.record} />

      {now.length > 0 && (
        <>
          <h3 className="drawer-sub">In force now</h3>
          <ul className="sanction-list">
            {now.map((s) => (
              <SanctionLine key={s.id} s={s} link={s.caseId ? <a href={`#/moderation/${s.caseId}`}>Open the case</a> : undefined} />
            ))}
          </ul>
        </>
      )}

      {before.length > 0 && (
        <details className="person-more" open={before.length <= FEW}>
          <summary>Earlier warnings, removals, mutes and bans ({before.length})</summary>
          <ul className="sanction-list">
            {before.map((s) => (
              <SanctionLine key={s.id} s={s} link={s.caseId ? <a href={`#/moderation/${s.caseId}`}>Open the case</a> : undefined} />
            ))}
          </ul>
        </details>
      )}

      {subject.priorReports.length > 0 && (
        <details className="person-more">
          <summary>
            Earlier reports about them ({subject.priorReports.length}
            {subject.record.reports > subject.priorReports.length ? ` of ${subject.record.reports}` : ''})
          </summary>
          <ul className="link-list">
            {subject.priorReports.map((r) => (
              <li key={r.id}>
                {r.caseId ? <a href={`#/moderation/${r.caseId}`}>{categoryName(r.category)}</a> : <strong>{categoryName(r.category)}</strong>}
                <span className="subtle">{targetName(r.targetType)}</span>
                <Badge tone={r.status === 'actioned' ? 'warn' : 'neutral'}>{REPORT_OUTCOME[r.status] ?? r.status}</Badge>
                <Time value={r.createdAt} />
              </li>
            ))}
          </ul>
        </details>
      )}

      {subject.priorCases.length > 0 && (
        <details className="person-more">
          <summary>Earlier cases about them ({subject.priorCases.length})</summary>
          <ul className="link-list">
            {subject.priorCases.map((c) => (
              <li key={c.id}>
                <a href={`#/moderation/${c.id}`}>{categoryName(c.category)}</a>
                <Badge tone={statusTone(c.status)}>{statusName(c.status)}</Badge>
                <Time value={c.createdAt} />
              </li>
            ))}
          </ul>
        </details>
      )}

      {subject.linkedAccounts.length > 0 && (
        <>
          <h3 className="drawer-sub">Accounts on the same device or network</h3>
          <ul className="link-list">
            {subject.linkedAccounts.map((a) => (
              <li key={a.id}>
                <UserLink user={a} />
                <LinkedVia link={a} />
                {a.banned && <Badge tone="bad">Banned</Badge>}
              </li>
            ))}
          </ul>
          <p className="note">A shared network means seen there within two days of each other while few others used it — often a family. A shared device says more.</p>
        </>
      )}
    </Section>
  );
}

/** Who reported it and how far to trust them; "Sanction this reporter" is for reports made in bad faith. */
export function ReportersPanel({
  reports,
  media,
  onSanction,
  canAct,
  inDraft,
  sensitive,
}: {
  reports: CaseReportView[];
  media: CaseDetail['media'];
  onSanction: (reporterId: string) => void;
  canAct: boolean;
  /** Reporters who already have an action in the decision. */
  inDraft: ReadonlySet<string>;
  /** Pictures may be child abuse material: ask before showing one. */
  sensitive: boolean;
}): React.JSX.Element {
  // A later report that captured something different (an edit in between, another message) shows its own capture.
  const first = reports.map((r) => r.evidence).find(isSnapshot) ?? null;
  const differs = (e: unknown): boolean =>
    isSnapshot(e) && !!first && (e.targetId !== first.targetId || e.text !== first.text || e.caption !== first.caption || e.title !== first.title);
  return (
    <Section
      title={reports.length === 1 ? 'The report' : `${reports.length} reports`}
      description={reports.length === 0 ? undefined : 'Reporters are never named to the person they reported.'}
      className="reports-panel"
    >
      {reports.length === 0 ? (
        <p className="section-text">Nobody reported this: an automatic check opened the case.</p>
      ) : (
        <ol className="report-list">
          {reports.map((r, i) => (
            <li key={r.id} className="report-item">
              <div className="report-head">
                {r.reporter ? (
                  <UserLink user={r.reporter} minor={r.reporter.age === 'minor'} />
                ) : (
                  <span className="subtle">A deleted account</span>
                )}
                <Badge>{categoryName(r.category)}</Badge>
                <Time value={r.createdAt} />
                {r.weight < 1 && <Badge title="Accounts under a day old count half when the queue is ordered">New account</Badge>}
              </div>
              {r.note ? (
                <blockquote className="report-note" dir="auto">
                  {r.note}
                </blockquote>
              ) : (
                <p className="subtle report-note-none">No note.</p>
              )}
              {r.reporter && (
                <p className="report-trust">
                  {r.reporter.accuracyPercent === null
                    ? 'None of their reports has been decided yet.'
                    : `${r.reporter.accuracyPercent}% of their decided reports led to action.`}{' '}
                  {r.reporter.reportsLast30Days} {r.reporter.reportsLast30Days === 1 ? 'report' : 'reports'} in the last 30 days.{' '}
                  <AccountAge createdAt={r.reporter.accountCreatedAt} />
                </p>
              )}
              {i > 0 && isSnapshot(r.evidence) && differs(r.evidence) && (
                <details className="report-capture">
                  <summary>What this report captured</summary>
                  <Snapshot snapshot={r.evidence} media={media} sensitive={sensitive} />
                </details>
              )}
              {canAct && r.reporter && (
                <div className="report-actions">
                  <Button onClick={() => onSanction(r.reporter!.id)} disabled={inDraft.has(r.reporter.id)}>
                    {inDraft.has(r.reporter.id) ? 'In the decision' : 'Sanction this reporter'}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
