import { useEffect, useId, useMemo, useRef } from 'react';
import { TIPS_BULB_ON, TIPS_BULB_PARTS, tipsBulbSvg } from '@kurda/shared';
import { prefersReducedMotion } from '../lib/motion';
import { useDarkPage } from '../theme/useDarkPage';

/** The bulb's drawn size in the lesson's bar, beside 24-pixel hearts: a bulb is narrower, so it is drawn taller. */
export const BAR_BULB = 34;

/**
 * The lesson's tips as a glass bulb lit warm from within (shared art/tips-bulb.ts), standing beside the hearts as one
 * of them, as on the phone. Its light comes on once as the lesson opens, catching and dipping as a filament does; under
 * reduced motion it is simply lit. Decorative: the button around it carries the name.
 */
export function TipsBulb({ size = BAR_BULB }: { size?: number }): React.JSX.Element {
  const dark = useDarkPage();
  const prefix = `tb${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const parts = useMemo(
    () => TIPS_BULB_PARTS.map((part) => ({ part, html: { __html: tipsBulbSvg({ part, size, dark, idPrefix: `${prefix}${part}` }) } })),
    [size, dark, prefix],
  );
  const glow = useRef<HTMLSpanElement>(null);
  const light = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const frames = TIPS_BULB_ON.at.map((offset, i) => ({ offset, opacity: TIPS_BULB_ON.light[i] }));
    const runs = [glow.current, light.current].map((el) => el?.animate?.(frames, { duration: TIPS_BULB_ON.ms, delay: TIPS_BULB_ON.delayMs, fill: 'backwards' }));
    return () => runs.forEach((run) => run?.cancel());
    // Once, as the lesson opens.
  }, []);

  return (
    <span className="tips-bulb" style={{ width: size, height: size }} aria-hidden="true">
      {parts.map(({ part, html }) => (
        <span key={part} ref={part === 'glow' ? glow : part === 'light' ? light : undefined} className="tips-bulb-part" dangerouslySetInnerHTML={html} />
      ))}
    </span>
  );
}
