import { useLayoutEffect, useRef } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { StreakTile } from '../daily/StreakTile';
import { LeagueTile } from '../leagues/LeagueTile';
import { QuestsTile } from '../quests/QuestsTile';
import { measuringPen } from '../lib/useWordFit';
import { MomentsProvider } from './moments';
import './home.css';

/** Below this share of the text size a label is not shrunk further: it wraps onto a second line instead. */
const MIN_FIT = 0.8;

/**
 * The top of Home for a signed-in reader: the streak, today's quests and the week's league as three equal square tiles
 * in one row at every width, in reading order. Each opens what its card used to. Nothing for a visitor.
 */
export function HomeTiles(): React.JSX.Element | null {
  const { status } = useAuth();
  const row = useRef<HTMLDivElement>(null);
  useLabelFit(row);
  if (status !== 'signedIn') return null;
  return (
    <MomentsProvider>
      <div className="home-tiles" ref={row}>
        <StreakTile />
        <QuestsTile />
        <LeagueTile />
      </div>
    </MomentsProvider>
  );
}

/**
 * Keeps the three labels at one size that fits the narrowest tile on one line (`--home-tile-fit`), measured on a
 * canvas as their words or the row's width change. A language whose label would need under `MIN_FIT` wraps it onto two
 * lines instead (`data-wrap`), sized so its longest word fits.
 */
function useLabelFit(row: React.RefObject<HTMLDivElement | null>): void {
  useLayoutEffect(() => {
    const el = row.current;
    const pen = measuringPen();
    if (!el || !pen) return;
    const measure = (): void => {
      const labels = [...el.querySelectorAll<HTMLElement>('.home-tile:not(.is-loading) .home-tile-label')];
      if (labels.length === 0) return;
      const style = getComputedStyle(labels[0]!);
      const applied = parseFloat(el.style.getPropertyValue('--home-tile-fit')) || 1;
      pen.font = `${style.fontWeight} ${parseFloat(style.fontSize) / applied}px ${style.fontFamily}`;
      const fitOf = (pick: (text: string) => string[]): number =>
        Math.min(
          1,
          ...labels.map((label) => {
            const tile = label.parentElement!;
            const box = getComputedStyle(tile);
            const room = tile.clientWidth - parseFloat(box.paddingInlineStart) - parseFloat(box.paddingInlineEnd);
            const widest = Math.max(0, ...pick(label.textContent ?? '').map((w) => pen.measureText(w).width));
            return widest > 0 && room > 0 ? room / widest : 1;
          }),
        );
      const line = fitOf((text) => [text]);
      const wrap = line < MIN_FIT;
      const fit = wrap ? fitOf((text) => text.split(/\s+/)) : line;
      el.style.setProperty('--home-tile-fit', String(Math.floor(fit * 100) / 100));
      el.toggleAttribute('data-wrap', wrap);
    };
    measure();
    void document.fonts?.ready.then(measure);
    // A tile's words arrive with its data and change with the language; the tiles' width changes with the window.
    const words = new MutationObserver(measure);
    words.observe(el, { subtree: true, childList: true, characterData: true });
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    size?.observe(el);
    return () => {
      words.disconnect();
      size?.disconnect();
    };
  });
}
