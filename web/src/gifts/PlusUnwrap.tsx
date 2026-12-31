import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  PLUS_UNWRAP_GLOW,
  PLUS_UNWRAP_LOOK,
  PLUS_UNWRAP_PARTS,
  PLUS_UNWRAP_RAYS_REST,
  plusUnwrapDrawing,
  plusUnwrapPlay,
  type PlusGiftId,
  type PlusUnwrapLayer,
  type PlusUnwrapPart,
} from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { PremiumSeal } from '../profile/cosmetic-parts';
import { boxKeyframe } from './GiftBox';
import { GiftLight } from './GiftMoment';
import { useSvgId } from './useSvgId';
import './plus-unwrap.css';

/** The stage's width and height in pixels, and the seal's beside the name. */
const STAGE = 260;
const SEAL = 26;
/** The rosette's width on the stage, in its units, lobes and all (plus-unwrap.ts draws it 16 across the middle). */
const SEAL_UNITS = 16 * 2 * 1.05;

/** Where the light stands: dark until the leaves part, full while the seal turns in it, low once it has landed. */
type Light = 'shut' | 'lit' | 'rest';

/**
 * Hevalo+ unwrapped (shared plus-unwrap.ts): a card bound in teal and gold, its leaves held by the member's seal. The
 * seal is pressed, the leaves swing open on a gold light, the seal rises and turns in it (a year ringed by twelve
 * gold beads), then flies down to settle beside the person's own name, where their seal is worn, over how long it is for and
 * when it starts. Each layer moves by transform and opacity alone. When `revealed` comes before the seal has landed (a
 * tap on Skip) it lands at once; under Reduce Motion only the landed seal, the name and the light are shown.
 */
export function PlusUnwrap({
  term,
  name,
  when,
  revealed,
  still,
}: {
  term: PlusGiftId;
  /** the person's own name, which the seal comes to rest beside */
  name: string;
  /** when the time starts, once known: running, waiting its turn, or kept while their own plan renews */
  when: string | null;
  revealed: boolean;
  still: boolean;
}): React.JSX.Element {
  const t = useT();
  const id = useSvgId('pu');
  const drawing = useMemo(() => plusUnwrapDrawing(term, { idPrefix: id }), [term, id]);
  const stage = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLSpanElement>(null);
  const parts = useRef<Partial<Record<PlusUnwrapPart, HTMLSpanElement | null>>>({});
  const lines = useRef<HTMLDivElement>(null);
  const runs = useRef<Animation[]>([]);
  const started = useRef(0);
  const settleAt = useRef(0);
  const [light, setLight] = useState<Light>(still ? 'rest' : 'shut');
  const [landed, setLanded] = useState(still);

  // The play is laid out before the first paint, so the seal is never seen anywhere but on the card or by the name.
  useLayoutEffect(() => {
    if (still) return;
    const box = stage.current?.getBoundingClientRect();
    const at = slot.current?.getBoundingClientRect();
    // nowhere laid out to fly to (a page not yet shown): the seal is simply by the name
    if (!box || !at || box.width === 0 || at.width === 0) {
      setLight('rest');
      setLanded(true);
      return;
    }
    const unit = box.width / 120;
    const to: [number, number] = [(at.left + at.width / 2 - box.left) / unit, (at.top + at.height / 2 - box.top) / unit];
    const play = plusUnwrapPlay(term, { to, scale: at.width / (SEAL_UNITS * unit) });
    started.current = performance.now();
    settleAt.current = play.settleMs;
    const timing: KeyframeAnimationOptions = { duration: play.ms, fill: 'both' };
    const list: Animation[] = [];
    for (const part of PLUS_UNWRAP_PARTS) {
      const el = parts.current[part];
      if (el && typeof el.animate === 'function') list.push(el.animate(play.tracks[part].map((k) => boxKeyframe(k, unit)), timing));
    }
    // the name and what follows it rise in as the seal lands
    const words = lines.current;
    if (words && typeof words.animate === 'function') {
      const from = Math.max(0, play.settleMs - 160) / play.ms;
      list.push(
        words.animate(
          [
            { offset: 0, opacity: 0, transform: 'translateY(6px)' },
            { offset: from, opacity: 0, transform: 'translateY(6px)', easing: 'ease-out' },
            { offset: Math.min(1, from + 300 / play.ms), opacity: 1, transform: 'translateY(0)' },
            { offset: 1, opacity: 1, transform: 'translateY(0)' },
          ],
          timing,
        ),
      );
    }
    runs.current = list;
    const lit = window.setTimeout(() => setLight('lit'), play.burstMs);
    const rest = window.setTimeout(() => {
      setLight('rest');
      setLanded(true);
    }, play.settleMs);
    return () => {
      window.clearTimeout(lit);
      window.clearTimeout(rest);
      list.forEach((r) => r.cancel());
    };
  }, [term, still]);

  // Skipped before the seal landed: everything goes to where it ends.
  useEffect(() => {
    if (!revealed || still || landed) return;
    if (performance.now() - started.current >= settleAt.current) return;
    runs.current.forEach((r) => r.finish());
    setLight('rest');
    setLanded(true);
  }, [revealed, still, landed]);

  return (
    <div className="plus-unwrap" data-light={light} style={{ '--rays-rest': String(PLUS_UNWRAP_RAYS_REST) } as CSSProperties}>
      <GiftLight sku={`plus-gift-${term}`} look={PLUS_UNWRAP_LOOK} art={Math.round(STAGE / PLUS_UNWRAP_LOOK.halo)} lit={light === 'lit'} still={still} glow={PLUS_UNWRAP_GLOW}>
        <div ref={stage} className="plus-unwrap-stage" style={{ width: STAGE, height: STAGE }}>
          {!still &&
            PLUS_UNWRAP_PARTS.map((part) => (
              <span
                key={part}
                ref={(el) => void (parts.current[part] = el)}
                className="plus-unwrap-part"
                data-part={part}
                // the flying seal gives way to the seal by the name once it has landed there
                style={{ ...placeOf(drawing.layers[part], drawing.pivots[part]), ...(part === 'seal' && landed ? { visibility: 'hidden' } : {}) }}
                dangerouslySetInnerHTML={{ __html: layerSvg(drawing.layers[part]) }}
              />
            ))}
          <div ref={lines} className="plus-unwrap-lines">
            <p className="plus-unwrap-name">
              <span dir="auto">{name}</span>
              <span ref={slot} className="plus-unwrap-slot" style={{ width: SEAL, height: SEAL }}>
                {landed && <PremiumSeal size={SEAL} />}
              </span>
            </p>
            <b className="plus-unwrap-length">{t(term === 'year' ? 'giftWall.plus.year' : 'giftWall.plus.month')}</b>
            {when && <span className="plus-unwrap-when">{when}</span>}
          </div>
        </div>
      </GiftLight>
    </div>
  );
}

const pct = (v: number, of: number): string => `${Math.round((v / of) * 100000) / 1000}%`;

/** A layer's place on the stage, and the point it turns about, as shares of its own box. */
function placeOf(layer: PlusUnwrapLayer, [px, py]: readonly [number, number]): CSSProperties {
  const { x, y, w, h } = layer.box;
  return { left: pct(x, 120), top: pct(y, 120), width: pct(w, 120), height: pct(h, 120), transformOrigin: `${pct(px - x, w)} ${pct(py - y, h)}` };
}

/** A layer as its own picture, filling its box. */
function layerSvg(layer: PlusUnwrapLayer): string {
  const { x, y, w, h } = layer.box;
  return `<svg viewBox="${x} ${y} ${w} ${h}" width="100%" height="100%" focusable="false">${layer.markup}</svg>`;
}
