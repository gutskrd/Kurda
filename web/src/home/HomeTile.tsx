import { Link } from 'react-router-dom';
import { Skeleton } from '../components/Skeleton';
import type { TileKind } from './moments';

/**
 * One of Home's three square tiles: a drawing, one big number and a short label, the whole tile one press that opens
 * the sheet or page its feature has. The words are drawn for the eye and `name` is what a screen reader hears. `mark`
 * sits on the drawing's corner, `reward` rims the tile in gold while something waits to be opened or claimed, and
 * `moment` plays the tile's one small motion (home.css).
 */
export function HomeTile({
  kind,
  art,
  number,
  label,
  name,
  mark,
  reward = false,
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
  reward?: boolean;
  moment?: boolean;
  /** Its data did not load: the drawing is quieter and a press asks again. */
  failed?: boolean;
  /** A page to go to, or else `onClick` opens a sheet (`dialog`) or reloads. */
  to?: string;
  dialog?: boolean;
  onClick?: () => void;
}): React.JSX.Element {
  const state = `is-${kind}${reward ? ' is-reward' : ''}${moment ? ' is-moment' : ''}${failed ? ' is-failed' : ''}`;
  const inside = (
    <>
      <span className="home-tile-art" aria-hidden="true">
        {art}
        {mark}
      </span>
      <span className="home-tile-number" aria-hidden="true">
        {number}
      </span>
      <span className="home-tile-label" aria-hidden="true">
        {label}
      </span>
    </>
  );
  if (to) {
    return (
      <Link to={to} className={`home-tile ${state}`} aria-label={name}>
        {inside}
      </Link>
    );
  }
  return (
    <button type="button" className={`home-tile ${state}`} aria-label={name} aria-haspopup={dialog ? 'dialog' : undefined} onClick={onClick}>
      {inside}
    </button>
  );
}

/** A tile's shape in grey while its numbers load, so the row never jumps. */
export function HomeTileSkeleton({ kind }: { kind: TileKind }): React.JSX.Element {
  return (
    <span className={`home-tile is-${kind} is-loading skeleton-late`} aria-hidden="true">
      <span className="home-tile-art">
        <Skeleton circle fill />
      </span>
      <span className="home-tile-number">
        <Skeleton line w={36} />
      </span>
      <span className="home-tile-label">
        <Skeleton line w={64} />
      </span>
    </span>
  );
}
