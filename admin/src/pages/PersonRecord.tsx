/** Who somebody is and what the team has on file about them, shown wherever something of theirs is decided. */
import { Fragment } from 'react';
import type { SafetyRecord } from '@kurda/shared';
import { useApiImage } from '../apiImage';
import { recordFigures } from '../safetyRecord';
import { Avatar, Icon } from '../ui';

/** "24 h" never falls apart at the end of a line. */
const unbroken = (words: string): string => words.replace(/(\d) (?=\w)|(\w) (?=\d)/g, '$1$2\u00a0');

/** The record in a line, for a row or a tile: only what there is, or that there is nothing. */
export function RecordLine({ record, lead }: { record: SafetyRecord | null | undefined; lead?: string }): React.JSX.Element | null {
  if (!record) return null;
  const facts = recordFigures(record).filter((f) => f.times > 0);
  return (
    <p className="record-line">
      {lead && <span className="record-lead">{lead} </span>}
      {facts.length === 0
        ? 'Nothing on file'
        : facts.map((f, i) => (
            <Fragment key={f.key}>
              {i > 0 && ', '}
              <span className={`record-fact${f.now ? ' is-now' : ''}`}>{unbroken(i === 0 ? f.short[0]!.toUpperCase() + f.short.slice(1) : f.short)}</span>
            </Fragment>
          ))}
    </p>
  );
}

/** The five figures under each other; one that is nought stays, quiet, so nothing has to be looked for. */
export function RecordFigures({ record }: { record: SafetyRecord }): React.JSX.Element {
  return (
    <dl className="record-figures">
      {recordFigures(record).map((f) => (
        <div key={f.key} className={`record-figure${f.times === 0 ? ' is-none' : ''}${f.now ? ' is-now' : ''}`}>
          <dt>{f.label}</dt>
          <dd>
            <strong>{f.times}</strong>
            {f.more.length > 0 && <span>{unbroken(f.more.join(', '))}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Their picture, name and words about themselves as they are now. The picture is fetched only when somebody asks to see
 * it, as every other picture here, and each look is on the audit log.
 */
export function PersonCard({
  person,
  children,
}: {
  person: { id: string; username: string; displayName?: string | null; bio?: string | null; hasPhoto?: boolean };
  /** Beside the name: the link, the age, how old the account is. */
  children?: React.ReactNode;
}): React.JSX.Element {
  const photo = useApiImage(person.hasPhoto ? `/admin/users/${encodeURIComponent(person.id)}/photo` : null, 'moderation');
  return (
    <div className="person-card">
      <div className="person-photo">
        {photo.src ? (
          <button type="button" className="person-photo-button" onClick={photo.hide} aria-label="Hide their picture">
            <img src={photo.src} alt={`The picture of @${person.username}`} draggable={false} onError={() => photo.failed('It didn’t load.')} />
          </button>
        ) : person.hasPhoto ? (
          <button type="button" className="person-photo-button is-hidden" onClick={() => void photo.show()} disabled={photo.busy} aria-label="Show their picture">
            <Icon name="eye" size={22} />
          </button>
        ) : (
          <Avatar name={person.displayName ?? person.username} size={72} />
        )}
      </div>
      <div className="person-words">
        {person.displayName && (
          <strong className="person-name" dir="auto">
            {person.displayName}
          </strong>
        )}
        <div className="person-head">{children}</div>
        {person.bio ? (
          <p className="person-bio" dir="auto">
            {person.bio}
          </p>
        ) : (
          <p className="subtle person-bio">No words about themselves.</p>
        )}
        {photo.error && (
          <span className="field-error" role="alert">
            {photo.error}
          </span>
        )}
      </div>
    </div>
  );
}
