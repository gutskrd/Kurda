import { useEffect, useRef, useState } from 'react';
import { GARDEN_LEVELS, GARDEN_WATER_PER_LESSON, type GardenLevel } from '@kurda/shared';
import { GardenScene, type SceneThing } from '../garden/GardenScene';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { prefersReducedMotion } from '../lib/motion';
import { useOnScreen } from './parts';
import '../garden/garden.css';

/**
 * The garden section's card: one garden shown at its three sizes of land, a first day's sapling and tomato patch, the
 * second ring planted, and the whole hill, with the lessons each ring of land opens from by the shared garden rules.
 * The first time the card comes into view it moves on by itself and the view draws back as the land grows; its marks
 * jump to any of the three. The page never holds the scroll for it. Under Reduce Motion the whole hill shows and the
 * marks choose.
 */
const LEVELS: readonly GardenLevel[] = [1, 2, 3];

/** The lessons that open a level's land: none for the first, then the drops each ring asks at a lesson's water. */
export const lessonsFor = (level: GardenLevel): number => (level === 1 ? 0 : Math.ceil(GARDEN_LEVELS[level - 2]!.earned / GARDEN_WATER_PER_LESSON));

const spot = (kind: SceneThing['kind'], u: number, v: number, stage: 0 | 1 | 2 = 2, ready = false): SceneThing => ({ kind, u, v, stage, ready });

/** What the garden holds at each size: a likely garden, not anyone's own. */
const SHOWN: Record<GardenLevel, readonly SceneThing[]> = {
  1: [spot('beru', 3, 3, 0), spot('tomatoes', 4, 3, 1)],
  2: [
    spot('apple', 2, 2, 1),
    spot('tulips', 3, 2),
    spot('poppies', 4, 2),
    spot('well', 1, 3),
    spot('daisies', 2, 3),
    spot('beru', 3, 3, 1),
    spot('tomatoes', 4, 3, 2, true),
    spot('bench', 2, 4),
    spot('lavender', 3, 4),
  ],
  3: [
    spot('hinar', 1, 1),
    spot('apple', 2, 1, 2, true),
    spot('kaj', 4, 0),
    spot('irises', 3, 1),
    spot('birdhouse', 5, 1),
    spot('well', 1, 2),
    spot('tulips', 2, 2),
    spot('poppies', 3, 2),
    spot('roses', 4, 2),
    spot('flag', 0, 3),
    spot('daisies', 2, 3),
    spot('beru', 3, 3),
    spot('tomatoes', 4, 3, 2, true),
    spot('sunflowers', 5, 3),
    spot('lavender', 1, 4),
    spot('bench', 2, 4),
    spot('beehive', 4, 4),
    spot('narcissus', 3, 4),
    spot('pumpkin', 5, 4),
    spot('kilim', 2, 5),
    spot('cabbage', 4, 5),
  ],
};

const STAGE_NAME: Record<GardenLevel, MessageKey> = { 1: 'landing.garden.stage.1', 2: 'landing.garden.stage.2', 3: 'landing.garden.stage.3' };
/** How long each size stands before the next as it grows by itself, and how long it waits once in view. */
const STAGE_MS = 2200;
const START_MS = 900;

export function GardenGrowth(): React.JSX.Element {
  const t = useT();
  const [still] = useState(prefersReducedMotion);
  const [level, setLevel] = useState<GardenLevel>(still ? 3 : 1);
  const box = useRef<HTMLDivElement>(null);
  // It grows once, the first time it is well in view; a chosen size stops it where it is.
  const seen = useOnScreen(box, 0.45);
  const [growing, setGrowing] = useState(!still);

  useEffect(() => {
    if (!growing || !seen) return;
    if (level >= 3) {
      setGrowing(false);
      return;
    }
    const timer = window.setTimeout(() => setLevel((l) => Math.min(3, l + 1) as GardenLevel), level === 1 ? START_MS + STAGE_MS : STAGE_MS);
    return () => window.clearTimeout(timer);
  }, [growing, seen, level]);

  const show = (l: GardenLevel): void => {
    setGrowing(false);
    setLevel(l);
  };

  const stageName = (l: GardenLevel): string => t(STAGE_NAME[l]);
  const lessonText = (l: GardenLevel): string => (lessonsFor(l) === 0 ? t('landing.garden.firstDay') : t('landing.garden.from', { count: lessonsFor(l) }));
  // The track reaches each mark as its size begins and the last at the whole hill.
  const track = (level - 1) / 2;
  return (
    <div className="fp-garden-card" ref={box}>
      <ol className="fp-garden-steps">
        {LEVELS.map((l) => (
          <li key={l} className={`fp-garden-step${l === level ? ' is-on' : l < level ? ' is-past' : ''}`} aria-current={l === level ? 'step' : undefined}>
            <span className="fp-garden-step-mark" aria-hidden="true" />
            <strong>{stageName(l)}</strong>
            <span>{lessonText(l)}</span>
          </li>
        ))}
      </ol>
      <div className="fp-garden-main">
        <div className="fp-garden-top">
          {/* Every size's words in one place, only the one shown visible, so a longer one moves nothing as it grows. */}
          <div className="fp-garden-captions">
            {LEVELS.map((l) => (
              <p key={l} className={`fp-garden-caption${l === level ? ' is-on' : ''}`} aria-hidden={l === level ? undefined : true}>
                <strong>{stageName(l)}</strong>
                <span>{lessonText(l)}</span>
              </p>
            ))}
          </div>
          <p className="fp-garden-count" aria-hidden="true">
            <span>{t('daily.stats.lessons')}</span>
            <strong>{lessonsFor(level)}</strong>
          </p>
        </div>
        <div className="fp-garden-art">
          <GardenScene level={level} things={SHOWN[level]} label={t('landing.garden.label', { stage: stageName(level) })} className="is-glimpse" />
        </div>
        <div className="fp-garden-track" style={{ '--garden-track': track.toFixed(4) } as React.CSSProperties}>
          <span className="fp-garden-fill" aria-hidden="true" />
          <div className="fp-garden-dots" role="group" aria-label={t('landing.garden.stages')}>
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                className={`fp-garden-dot${l === level ? ' is-on' : l < level ? ' is-past' : ''}`}
                aria-pressed={l === level}
                aria-label={stageName(l)}
                onClick={() => show(l)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
