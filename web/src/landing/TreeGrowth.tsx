import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { TREE_FIRST_WATER, TREE_GROWTH, TREE_STAGES, TREE_WATER_PER_LESSON, treeSvg, type TreeStage } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { stageName } from '../tree/names';
import { prefersReducedMotion } from '../lib/motion';
import { useOnScreen } from './parts';

/**
 * The tree section's card: a pomegranate tree (a kind anyone can plant first) grown through its seven stages, with how
 * many lessons each stage takes by the shared growth rules. The first time the card comes into view it grows on its own,
 * a stage at a time, a few drops of water falling each time; its marks jump to any stage. Over it, the stage it has
 * reached and the lessons that take; beside it, where there is room, every stage in order. The page never holds the
 * scroll for it, and nothing is drawn per scrolled frame. Under Reduce Motion the great tree shows and the marks choose.
 */
const SPECIES = 'hinar';
const STAGES = Array.from({ length: TREE_STAGES }, (_, i) => i as TreeStage);
const LAST = (TREE_STAGES - 1) as TreeStage;
/** How long each stage stands before the next as it grows on its own, and how long it waits once in view. */
const STAGE_MS = 720;
const START_MS = 350;

/** Lessons since planting to reach a stage: the planting water brings the seed up, then every lesson pours two drops. */
export function lessonsFor(stage: TreeStage): number {
  return Math.max(0, Math.round((TREE_GROWTH[stage] - TREE_FIRST_WATER) / TREE_WATER_PER_LESSON));
}

export function TreeGrowth(): React.JSX.Element {
  const t = useT();
  const id = useId().replace(/[^A-Za-z0-9]/g, '');
  const [still] = useState(prefersReducedMotion);
  const [stage, setStage] = useState<TreeStage>(still ? LAST : 0);
  const box = useRef<HTMLDivElement>(null);
  // It grows once, the first time it is well in view; a chosen stage stops it where it is.
  const seen = useOnScreen(box, 0.45);
  const [growing, setGrowing] = useState(!still);
  // Each stage gained waters it once more.
  const [watered, setWatered] = useState(0);
  const was = useRef(stage);
  useEffect(() => {
    if (stage > was.current && !still) setWatered((n) => n + 1);
    was.current = stage;
  }, [stage, still]);
  const layers = useMemo(() => STAGES.map((s) => ({ __html: treeSvg({ species: SPECIES, stage: s, size: 360, idPrefix: `lt${id}${s}` }) })), [id]);

  useEffect(() => {
    if (!growing || !seen) return;
    if (stage >= LAST) {
      setGrowing(false);
      return;
    }
    const timer = window.setTimeout(() => setStage((s) => Math.min(LAST, s + 1) as TreeStage), stage === 0 ? START_MS + STAGE_MS : STAGE_MS);
    return () => window.clearTimeout(timer);
  }, [growing, seen, stage]);

  const show = (s: TreeStage): void => {
    setGrowing(false);
    setStage(s);
  };

  const lessonText = (s: TreeStage): string => (lessonsFor(s) === 0 ? t('landing.tree.firstDay') : t('landing.tree.after', { count: lessonsFor(s) }));
  // The track reaches each mark as its stage begins and the last at the great tree.
  const track = stage / LAST;
  return (
    <div className="fp-tree-card" ref={box}>
      <ol className="fp-tree-steps">
        {STAGES.map((s) => (
          <li key={s} className={`fp-tree-step${s === stage ? ' is-on' : s < stage ? ' is-past' : ''}`} aria-current={s === stage ? 'step' : undefined}>
            <span className="fp-tree-step-mark" aria-hidden="true" />
            <strong>{stageName(t, s)}</strong>
            <span>{lessonText(s)}</span>
          </li>
        ))}
      </ol>
      <div className="fp-tree-main">
        <div className="fp-tree-top">
          {/* Every stage's name in one place, only the stage's shown, so a longer one moves nothing as the tree grows. */}
          <div className="fp-tree-captions">
            {STAGES.map((s) => (
              <p key={s} className={`fp-tree-caption${s === stage ? ' is-on' : ''}`} aria-hidden={s === stage ? undefined : true}>
                <strong>{stageName(t, s)}</strong>
                <span>{lessonText(s)}</span>
              </p>
            ))}
          </div>
          <p className="fp-tree-count" aria-hidden="true">
            <span>{t('daily.stats.lessons')}</span>
            <strong>{lessonsFor(stage)}</strong>
          </p>
        </div>
        <div className="fp-tree-art" role="img" aria-label={t('landing.tree.label', { stage: stageName(t, stage) })}>
          {layers.map((l, i) => (
            <span key={i} className={`fp-tree-layer${i === stage ? ' is-on' : i < stage ? ' is-past' : ''}`} dangerouslySetInnerHTML={l} />
          ))}
          {watered > 0 && (
            <span className="fp-tree-drops" key={watered} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
        </div>
        <div className="fp-tree-track" style={{ '--tree-track': track.toFixed(4) } as React.CSSProperties}>
          <span className="fp-tree-fill" aria-hidden="true" />
          <div className="fp-tree-dots" role="group" aria-label={t('tree.stages')}>
            {STAGES.map((s) => (
              <button
                key={s}
                type="button"
                className={`fp-tree-dot${s === stage ? ' is-on' : s < stage ? ' is-past' : ''}`}
                aria-pressed={s === stage}
                aria-label={stageName(t, s)}
                onClick={() => show(s)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
