import { useMemo } from 'react';
import { numberText, plusSealSvg, royalLoopPicture } from '@kurda/shared';
import type { LevelInfo, ProfileBackground, ProfileIcon } from '../lib/types';
import { useLocale, useT } from '../i18n/I18nProvider';
import { playsMotion } from '../lib/motion';
import { RoyalLoop } from './RoyalLoop';

/**
 * Cosmetic render parts shared by the profile popup and the full profile, so both look the same. Presentation only;
 * the server resolves ownership.
 */

/**
 * Renders an equipped background as the right element for its media type. The royal velvet also lives: its round lies
 * over the still, a sibling in the same positioned banner, wherever motion is wanted.
 */
export function CosmeticBackground({ background, className }: { background: ProfileBackground; className?: string }): React.JSX.Element {
  const cls = className ?? 'pcard-bg-media';
  const living = useMemo(() => (background.type === 'image' && playsMotion() ? royalLoopPicture(background.url) : null), [background.type, background.url]);
  if (background.type === 'video') {
    return (
      <video
        className={cls}
        src={background.url}
        autoPlay
        muted
        loop
        playsInline
        aria-hidden="true"
        tabIndex={-1}
      />
    );
  }
  // image + gif both render as <img> (gif animates natively)
  const still = <img className={cls} src={background.url} alt="" aria-hidden="true" />;
  if (!living) return still;
  return (
    <>
      {still}
      <RoyalLoop key={background.url} picture={living} />
    </>
  );
}

/** The level, a bar toward the next one, and a line saying what is left to earn, all from the server. */
export function LevelBar({ level }: { level: Pick<LevelInfo, 'level' | 'xp' | 'nextLevelXp' | 'progress'> }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const pct = Math.round(Math.min(1, Math.max(0, level.progress)) * 100);
  const toNext = Math.max(0, level.nextLevelXp - level.xp);
  const next = t('profile.xpToLevel', { xp: numberText(toNext, locale), level: level.level + 1 });
  return (
    <div className="pcard-level">
      <span className="pcard-level-badge">{t('profile.levelN', { level: level.level })}</span>
      <div className="pcard-level-track" role="progressbar" aria-label={next} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        {/* a full-width fill moved along its track by `--p` (styles/motion.css), as the lesson's bar is */}
        <div className="pcard-level-fill" style={{ '--p': pct / 100 } as React.CSSProperties} />
      </div>
      <span className="pcard-level-next" aria-hidden="true">{next}</span>
    </div>
  );
}

/**
 * A Hevalo+ member's mark, right after the name as a verified mark sits: the gold seal with the crown (shared
 * `plusSealSvg`), which says "Hevalo+ member" to a screen reader and on hover.
 */
export function PremiumSeal({ size = 24 }: { size?: number }): React.JSX.Element {
  const t = useT();
  const label = t('profile.premiumMember');
  const markup = useMemo(() => ({ __html: plusSealSvg({ size, title: label }) }), [size, label]);
  return (
    <span className="premium-seal" role="img" aria-label={label} title={label} style={{ width: size, height: size }}>
      <span aria-hidden="true" dangerouslySetInnerHTML={markup} />
    </span>
  );
}

/**
 * The equipped icon as a decorative layer straddling the avatar's edge, inside a position:relative avatar container
 * whose CSS sizes it; never baked into the avatar image.
 */
export function IconOverlay({ icon }: { icon: ProfileIcon }): React.JSX.Element {
  const t = useT();
  return (
    <img
      className="cosmetic-icon-overlay"
      src={icon.url}
      alt=""
      role="img"
      aria-label={t('profile.premiumIcon')}
    />
  );
}
