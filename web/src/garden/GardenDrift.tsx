import type { GardenDrift as DriftKind } from '@kurda/shared';
import { useGardenStill } from './calm';

/** How many pieces drift for each kind: few enough to stay calm, enough to read as weather. */
const PIECES: Record<DriftKind, number> = { petals: 14, leaves: 12, snow: 22, sugar: 14, embers: 14, fireflies: 9, glints: 10 };

/** A spread that looks scattered but is the same on every visit, so nothing jumps when the page draws again. */
const spread = (n: number, salt: number): number => ((n * 73 + salt * 31) % 97) / 97;

/**
 * What drifts over a garden's look: petals, leaves, snow or sugar falling and swaying, embers rising, fireflies
 * wandering, or flakes of crystal turning as they fall. Each piece loops on its own time from its own place. Nothing is
 * drawn for a learner who asks for less motion, or for a calm garden.
 */
export function GardenDrift({ kind }: { kind: DriftKind }): React.JSX.Element | null {
  const still = useGardenStill();
  if (still) return null;
  return (
    <span className={`garden-drift is-${kind}`} aria-hidden="true">
      {Array.from({ length: PIECES[kind] }, (_, n) => (
        <span
          key={n}
          className="garden-drift-lane"
          style={
            {
              '--x': `${(spread(n, 1) * 100).toFixed(1)}%`,
              '--y': `${(10 + spread(n, 5) * 60).toFixed(1)}%`,
              '--t': `${(9 + spread(n, 2) * 9).toFixed(2)}s`,
              '--d': `${(-spread(n, 3) * 18).toFixed(2)}s`,
              '--s': (0.7 + spread(n, 4) * 0.6).toFixed(2),
              '--w': `${(spread(n, 6) > 0.5 ? 1 : -1) * (8 + spread(n, 7) * 14)}px`,
              '--k': n % 3,
            } as React.CSSProperties
          }
        >
          <span className="garden-drift-piece" />
        </span>
      ))}
    </span>
  );
}
