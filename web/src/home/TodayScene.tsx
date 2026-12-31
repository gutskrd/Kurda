import { useId, useMemo } from 'react';
import { todaySceneSvg, treeSkyAt } from '@kurda/shared';
import { useDarkPage } from '../theme/useDarkPage';
import './today-scene.css';

/**
 * The painting of the reader's hour (shared `todaySceneSvg`): the road's valley under the hour's sky, in the page's own
 * light and at night always the dark one, as a band across the top of Home's day sheet and over the streak kept at a
 * lesson's end. Still, so it never asks to be watched. Decorative.
 */
export function TodayScene({ hour }: { hour: number }): React.JSX.Element {
  const sky = treeSkyAt(hour);
  const dark = useDarkPage() || sky === 'night';
  const id = `td${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  const land = useMemo(() => ({ __html: todaySceneSvg({ sky, dark, layer: 'land', size: 480, idPrefix: `${id}l` }) }), [sky, dark, id]);
  const light = useMemo(() => ({ __html: todaySceneSvg({ sky, dark, layer: 'light', size: 480, idPrefix: `${id}s` }) }), [sky, dark, id]);
  return (
    <div className="today-scene" data-sky={sky} aria-hidden="true">
      <span className="today-scene-layer" dangerouslySetInnerHTML={land} />
      <span className="today-scene-layer" dangerouslySetInnerHTML={light} />
    </div>
  );
}
