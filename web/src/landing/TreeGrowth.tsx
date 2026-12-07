import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { TREE_FIRST_WATER, TREE_GROWTH, TREE_STAGES, TREE_WATER_PER_LESSON, treeSvg, type TreeStage } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { stageName } from '../tree/names';
import { prefersReducedMotion } from '../lib/motion';

/**
 * The tree section's card: a pomegranate tree (a kind anyone can plant first) grown through its seven stages by the
 * scroll itself, as the section passes under the reader, with how many lessons each stage takes by the shared growth
 * rules. Over it, the stage it has reached and a count of lessons that runs up with the scroll; under it, a track that
 * fills toward the great tree, its marks jumping to a stage; beside it, where there is room, every stage in order. Each
 * time it grows, a few drops of water fall on it. Under Reduce Motion the section does not hold the screen, the great
 * tree shows, and the marks choose the stage.
 */
const SPECIES = 'hinar';
const STAGES = Array.from({ length: TREE_STAGES }, (_, i) => i as TreeStage);

/** Lessons since planting to reach a stage: the planting water brings the seed up, then every lesson pours two drops. */
export function lessonsFor(stage: TreeStage): number {
  return Math.max(0, Math.round((TREE_GROWTH[stage] - TREE_FIRST_WATER) / TREE_WATER_PER_LESSON));
}

/** The lessons to have come a share of the way from seed to great tree, counted on between one stage and the next. */
export function lessonsAt(grown: number): number {
  const at = Math.min(TREE_STAGES - 1, Math.max(0, grown * TREE_STAGES));
  const s = Math.floor(at) as TreeStage;
  if (s >= TREE_STAGES - 1) return lessonsFor((TREE_STAGES - 1) as TreeStage);
  return Math.floor(lessonsFor(s) + (at - s) * (lessonsFor((s + 1) as TreeStage) - lessonsFor(s)));
}

export function TreeGrowth(): React.JSX.Element {
  const t = useT();
  const id = useId().replace(/[^A-Za-z0-9]/g, '');
  const [still] = useState(prefersReducedMotion);
  // How far through its growth the scroll has brought it, 0 to 1; its stage is which seventh of the way that is.
  const [grown, setGrown] = useState(still ? 1 : 0);
  const stage = Math.min(TREE_STAGES - 1, Math.floor(grown * TREE_STAGES)) as TreeStage;
  const box = useRef<HTMLDivElement>(null);
  // Each stage gained waters it once more; going back up the page takes the water with it.
  const [watered, setWatered] = useState(0);
  const was = useRef(stage);
  useEffect(() => {
    if (stage > was.current && !still) setWatered((n) => n + 1);
    was.current = stage;
  }, [stage, still]);
  const layers = useMemo(() => STAGES.map((s) => ({ __html: treeSvg({ species: SPECIES, stage: s, size: 360, idPrefix: `lt${id}${s}` }) })), [id]);

  // The section is taller than the screen and its inside stays put, so how far it has been scrolled through is the stage.
  useEffect(() => {
    const section = box.current?.closest('section');
    if (still || !section || typeof IntersectionObserver === 'undefined') return;
    let frame = 0;
    const read = (): void => {
      frame = 0;
      const r = section.getBoundingClientRect();
      // A jump far past the section (to the top of the page, say) leaves the tree as it last grew.
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const run = r.height - window.innerHeight;
      const p = run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 1;
      setGrown(p);
    };
    const onScroll = (): void => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    const io = new IntersectionObserver((entries) => {
      const on = entries[entries.length - 1]?.isIntersecting ?? false;
      if (on) {
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        onScroll();
      } else {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
      }
    });
    io.observe(section);
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [still]);

  /** A dot scrolls to its stage's stretch of the section, or, held still, shows that stage. */
  const show = (s: TreeStage): void => {
    const section = box.current?.closest('section');
    if (still || !section) {
      setGrown(s / (TREE_STAGES - 1));
      return;
    }
    const top = section.getBoundingClientRect().top + window.scrollY;
    const run = section.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + (run * (s + 0.5)) / TREE_STAGES, behavior: 'smooth' });
  };

  const lessonText = (s: TreeStage): string => (lessonsFor(s) === 0 ? t('landing.tree.firstDay') : t('landing.tree.after', { count: lessonsFor(s) }));
  // The track reaches each mark as its stage begins and the last at the great tree.
  const track = still ? stage / (TREE_STAGES - 1) : Math.min(1, (grown * TREE_STAGES) / (TREE_STAGES - 1));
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
            <strong>{lessonsAt(still ? stage / (TREE_STAGES - 1) : grown)}</strong>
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
