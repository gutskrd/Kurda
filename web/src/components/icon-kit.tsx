/** What every icon is made with: the app's line weight, Phosphor glyphs named for their meaning, the drawn currency and Hevalo's own glyphs. */
import type { Icon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { HEVALO_GLYPHS, facesForward, type CurrencyOptions, type HevaloGlyph } from '@kurda/shared';
import type { IconWeightUsed } from '../lib/iconWeights';

/** `regular` is closest to the 1.7px strokes of the earlier hand-drawn set. */
export const ICON_WEIGHT: IconWeightUsed = 'regular';

export interface P {
  size?: number;
  className?: string;
  /** Only the weights the build keeps (lib/iconWeights.ts). */
  weight?: IconWeightUsed;
}

/** Name an icon for what it means here, so the glyph can change in one place. */
export function named(Glyph: Icon, fallbackSize: number, defaultWeight: IconWeightUsed = ICON_WEIGHT) {
  return function NamedIcon({ size = fallbackSize, className, weight = defaultWeight }: P): React.JSX.Element {
    // The weight is marked on the drawing so a bold button can thicken its line to match its words (ui.css).
    return <Glyph size={size} className={className} weight={weight} data-weight={weight} aria-hidden />;
  };
}

/**
 * The currency drawn in colour (shared `coinSvg`), so it looks the same on every surface and on the phone.
 * Decorative, since the amount beside it says what it is.
 */
export function currency(draw: (opts: CurrencyOptions) => string, fallbackSize: number) {
  return function CurrencyIcon({ size = fallbackSize, className }: P): React.JSX.Element {
    // Drawn untitled: it stands beside its amount and is hidden from screen readers, so a title would only be stray text.
    const markup = useMemo(() => ({ __html: draw({ size, title: '' }) }), [size]);
    return (
      <span
        className={`currency-icon${className ? ` ${className}` : ''}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
        dangerouslySetInnerHTML={markup}
      />
    );
  };
}

/**
 * One of Hevalo's own glyphs (shared `HEVALO_GLYPHS`), drawn as the family's are: in the text's colour, hidden from
 * readers. `fill` draws its solid partner where it has one, and `bold` thickens the line by half, as on the phone.
 */
export function drawn(glyph: HevaloGlyph, fallbackSize: number, solid?: HevaloGlyph) {
  return function DrawnIcon({ size = fallbackSize, className, weight = ICON_WEIGHT }: P): React.JSX.Element {
    const shape = weight === 'fill' && solid ? solid : glyph;
    const bold = weight === 'bold' ? { stroke: 'currentColor', strokeWidth: 8, strokeLinejoin: 'round' as const } : null;
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 256 256"
        fill="currentColor"
        className={className}
        data-weight={weight}
        data-forward={facesForward(glyph) || undefined}
        aria-hidden="true"
        focusable="false"
      >
        {HEVALO_GLYPHS[shape].map((d) => (
          <path key={d} d={d} {...bold} />
        ))}
      </svg>
    );
  };
}
