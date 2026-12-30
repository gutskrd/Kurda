/**
 * The site's icons, from Phosphor, named for what they mean here so a glyph can change in one place.
 *
 * Each icon is imported from its own module, not the package barrel: dev and test serve unbundled ESM, and the barrel's
 * ~1500 re-exports take minutes to load. Each icon is made by a call marked pure, so the build leaves out what no page uses.
 */
import type { Icon } from '@phosphor-icons/react';
import { SquaresFour } from '@phosphor-icons/react/dist/icons/SquaresFour';
import { Check } from '@phosphor-icons/react/dist/icons/Check';
import { X } from '@phosphor-icons/react/dist/icons/X';
import { CaretRight } from '@phosphor-icons/react/dist/icons/CaretRight';
import { ArrowRight } from '@phosphor-icons/react/dist/icons/ArrowRight';
import { Lock } from '@phosphor-icons/react/dist/icons/Lock';
import { Play } from '@phosphor-icons/react/dist/icons/Play';
import { Pause } from '@phosphor-icons/react/dist/icons/Pause';
import { EnvelopeSimple } from '@phosphor-icons/react/dist/icons/EnvelopeSimple';
import { GlobeSimple } from '@phosphor-icons/react/dist/icons/GlobeSimple';
import { AppleLogo } from '@phosphor-icons/react/dist/icons/AppleLogo';
import { AndroidLogo } from '@phosphor-icons/react/dist/icons/AndroidLogo';
import { useMemo } from 'react';
import { gemSvg } from '@kurda/shared';
import type { IconWeightUsed } from '../lib/iconWeights';

interface IconProps {
  size?: number;
  className?: string;
  /** Only the weights the build keeps (lib/iconWeights.ts). */
  weight?: IconWeightUsed;
}

function named(Glyph: Icon, fallbackSize: number, defaultWeight: IconWeightUsed = 'regular') {
  return function NamedIcon({ size = fallbackSize, className, weight = defaultWeight }: IconProps): React.JSX.Element {
    // The weight is marked on the drawing so a bold button can thicken its line to match its words (ui.css).
    return <Glyph size={size} className={className} weight={weight} data-weight={weight} aria-hidden />;
  };
}

export const TilesIcon = /*#__PURE__*/ named(SquaresFour, 22);
export const CheckIcon = /*#__PURE__*/ named(Check, 22, 'bold');
export const CloseIcon = /*#__PURE__*/ named(X, 22);
export const ChevronIcon = /*#__PURE__*/ named(CaretRight, 18);
export const ArrowIcon = /*#__PURE__*/ named(ArrowRight, 18);
/** Something the visitor may not see, as a story among friends. */
export const LockIcon = /*#__PURE__*/ named(Lock, 22);
export const PlayIcon = /*#__PURE__*/ named(Play, 22, 'fill');
export const PauseIcon = /*#__PURE__*/ named(Pause, 22, 'fill');
export const MailIcon = /*#__PURE__*/ named(EnvelopeSimple, 22);
/** The language the site is read in. */
export const GlobeIcon = /*#__PURE__*/ named(GlobeSimple, 22);
/* The two phone platforms, solid as their own marks are, for the store buttons. */
export const IosIcon = /*#__PURE__*/ named(AppleLogo, 20, 'fill');
export const AndroidIcon = /*#__PURE__*/ named(AndroidLogo, 20, 'fill');

/** Gewher, the gems learning earns, drawn in colour as in the app; the words beside it say what it is. */
export function GemIcon({ size = 22 }: { size?: number }): React.JSX.Element {
  const markup = useMemo(() => ({ __html: gemSvg({ size, title: '' }) }), [size]);
  return <span className="currency-icon" style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={markup} />;
}
