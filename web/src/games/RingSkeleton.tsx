import { useMemo } from 'react';
import { stampShapeFor, stampSize, stampSvg, type HueName } from '@kurda/shared';
import { Skeleton, SkeletonButton, SkeletonRegion } from '../components/Skeleton';
import { useT } from '../i18n/I18nProvider';
import { StampRing, type RingItem, type RingWords } from './StampRing';
import './game-stamp.css';

/**
 * Learn's games ring while the list of games is on its way (pages/Games.tsx): the real ring (games/StampRing.tsx) holding
 * blank stamps, so its size, curve and the stamps turning away at its sides are the ones that follow and nothing moves
 * when the games arrive. Each blank is the perforated paper in the placeholder grey with the cover and name in their
 * places; under it, the line for today's game, the button and the row of covers. It is a picture only: nothing in it
 * takes a press or focus, and a screen reader hears "Loading…" once.
 */

/** How many blanks the ring holds: about as many games as a learner finds there, so the curve barely changes. */
const BLANKS = 6;
/** Any hue will do for a blank: the paper and the row of covers are drawn in the placeholder grey instead. */
const BLANK_HUE: HueName = 'teal';

/** One blank stamp at the ring's width: the paper, a cover's square and the name's two lines. */
function BlankStamp({ width }: { width: number }): React.JSX.Element {
  const { height, pad, art } = stampSize(width, true);
  const paper = useMemo(() => ({ __html: stampSvg({ width, height, paper: 'currentColor', glow: 'none', strength: 0, ...stampShapeFor(width) }) }), [width, height]);
  const style = { '--game-stamp-width': `${width}px`, '--game-stamp-height': `${height}px`, '--game-stamp-pad': `${pad}px` } as React.CSSProperties;
  return (
    <div className="game-stamp game-stamp--large gp-blank-stamp" style={style}>
      <span className="gp-blank-paper" aria-hidden="true" dangerouslySetInnerHTML={paper} />
      <div className="game-stamp-face">
        <Skeleton w={art} h={art} radius={Math.round(art * 0.22)} />
        <div className="game-stamp-words">
          <p className="game-stamp-name">
            <Skeleton line w={Math.round(width * 0.5)} />
          </p>
          <p className="game-stamp-meaning">
            <Skeleton line w={Math.round(width * 0.32)} />
          </p>
        </div>
      </div>
    </div>
  );
}

export function RingSkeleton({ width, dir }: { width: number; dir: 'ltr' | 'rtl' }): React.JSX.Element {
  const t = useT();
  const blanks = useMemo<RingItem[]>(() => Array.from({ length: BLANKS }, (_, i) => ({ id: `blank-${i}`, name: '', hue: BLANK_HUE })), []);
  const words: RingWords = {
    label: t('games.title'),
    slide: t('games.ring.slide'),
    about: () => '',
    previous: t('games.ring.previous'),
    next: t('games.ring.next'),
  };
  return (
    <SkeletonRegion label={t('common.loading')} className="gp-ring-skeleton">
      {/* The ring's own controls are inside, so the whole picture is set apart from presses, focus and reading. */}
      <div inert aria-hidden="true">
        <p className="gp-today">
          <Skeleton line w={112} style={{ marginInline: 'auto' }} />
        </p>
        <StampRing
          items={blanks}
          front={0}
          onFront={() => undefined}
          width={width}
          dir={dir}
          words={words}
          face={() => <BlankStamp width={width} />}
          back={() => null}
          thumb={() => <Skeleton w={28} h={28} radius={Math.round(28 * 0.22)} />}
        >
          <div className="gp-ways">
            <SkeletonButton size="lg" w={240} />
          </div>
        </StampRing>
      </div>
    </SkeletonRegion>
  );
}
