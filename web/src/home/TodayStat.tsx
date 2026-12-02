import { Link } from 'react-router-dom';
import { Skeleton } from '../components/Skeleton';
import type { TileKind } from './moments';

/**
 * One of the three columns of Home's "Today" card: a drawing, one big number and a short label, the column one press
 * that opens what its feature has. The drawing stands on a soft contact shadow in a faint glow of its own colour
 * (`glow`), so it sits on the scene rather than floats. The words are drawn for the eye and `name` is what a screen
 * reader hears. `mark` sits on the drawing's corner, and `moment` plays the column's one small motion (home.css).
 */
export function TodayStat({
  kind,
  art,
  number,
  label,
  name,
  mark,
  glow,
  moment = false,
  failed = false,
  to,
  dialog = false,
  onClick,
}: {
  kind: TileKind;
  art: React.ReactNode;
  number: string;
  label: string;
  name: string;
  mark?: React.ReactNode;
  /** The colour of the drawing's own light: the fire's amber, the chest's gold, the league's metal. */
  glow?: string;
  moment?: boolean;
  /** Its data did not load: the drawing is quieter and a press asks again. */
  failed?: boolean;
  /** A page to go to, or else `onClick` opens a sheet (`dialog`) or reloads. */
  to?: string;
  dialog?: boolean;
  onClick?: () => void;
}): React.JSX.Element {
  const state = `is-${kind}${moment ? ' is-moment' : ''}${failed ? ' is-failed' : ''}`;
  const inside = (
    <>
      <span className="today-stat-art" aria-hidden="true">
        {glow && !failed ? <span className="today-stat-halo" style={{ '--halo': glow } as React.CSSProperties} /> : null}
        <span className="today-stat-shadow" />
        {art}
        {mark}
      </span>
      <span className="today-stat-number" aria-hidden="true">
        {number}
      </span>
      <span className="today-stat-label" aria-hidden="true">
        {label}
      </span>
    </>
  );
  if (to) {
    return (
      <Link to={to} className={`today-stat ${state}`} aria-label={name}>
        {inside}
      </Link>
    );
  }
  return (
    <button type="button" className={`today-stat ${state}`} aria-label={name} aria-haspopup={dialog ? 'dialog' : undefined} onClick={onClick}>
      {inside}
    </button>
  );
}

/** A column's shape in grey while its numbers load, so the card never jumps. */
export function TodayStatSkeleton({ kind }: { kind: TileKind }): React.JSX.Element {
  return (
    <span className={`today-stat is-${kind} is-loading skeleton-late`} aria-hidden="true">
      <span className="today-stat-art">
        <Skeleton circle fill />
      </span>
      <span className="today-stat-number">
        <Skeleton line w={36} />
      </span>
      <span className="today-stat-label">
        <Skeleton line w={64} />
      </span>
    </span>
  );
}
