import { badgeColour, badgeLeft, badgeTierKey, badgeDef, badgeViewFraction, hasBadgeArt, type AppLocale, type BadgeView } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { BadgeMedal } from '../ranks/art';
import type { Translate } from '../i18n/I18nProvider';
import { badgeNamed, badgeTierNamed, unitWord, withMeaning } from '../ranks/names';

/** The parts of a badge every screen draws the same way: the medallion with its accessible name, tier and progress. */

/** The medal's label: "Agir · Zêr", "Agir · not earned yet" or "Secret badge". */
function medalTitle(t: Translate, view: MedalView): string {
  if (view.hidden) return t('badges.secret');
  const name = withMeaning(t, badgeNamed(t, view.key));
  if (view.tier <= 0) return t('badges.medalLocked', { name });
  const def = badgeDef(view.key);
  const tierKey = def ? badgeTierKey(def, view.tier) : null;
  if (!tierKey || (def?.tiers.length ?? 1) <= 1) return name;
  return t('badges.medalTier', { name, tier: badgeTierNamed(t, tierKey).name });
}

/** Enough of a badge to draw it: a full `BadgeView`, or a profile's `ShowcaseBadge`. */
interface MedalView {
  key: string;
  tier: number;
  hidden?: boolean;
}

export function Medal({
  view,
  size,
  shine = true,
  playing = false,
  bare = false,
}: {
  view: MedalView;
  size: number;
  shine?: boolean;
  playing?: boolean;
  /** Without the tier's pips or tag (ranks/art.tsx `BadgeMedal`). */
  bare?: boolean;
}): React.JSX.Element | null {
  const t = useT();
  return (
    <BadgeMedal
      badgeKey={view.key}
      tier={view.tier}
      state={view.hidden ? 'secret' : view.tier > 0 ? 'earned' : 'locked'}
      size={size}
      title={medalTitle(t, view)}
      shine={shine}
      playing={playing}
      bare={bare}
    />
  );
}

/**
 * The badge's colour as `--badge`, for the light under its tile and the wash behind its sheet (shared `badgeColour`):
 * grey until earned, violet for an unfound secret, and none for a badge this build has no art for.
 */
export function badgeWash(view: MedalView): React.CSSProperties | undefined {
  if (!hasBadgeArt(view.key)) return undefined;
  return { '--badge': badgeColour(view.key, view.hidden ? 'secret' : view.tier > 0 ? 'earned' : 'locked') } as React.CSSProperties;
}

/**
 * Progress towards the next tier, such as "7 / 30 days", or past halfway what is left ("3 days to go"); null once
 * every tier is earned or for a hidden secret.
 */
export function progressText(t: Translate, view: BadgeView, locale: AppLocale): string | null {
  if (view.hidden || view.next === null) return null;
  const left = badgeLeft(view);
  if (left !== null && left > 0) return t('badges.toGo', { count: left.toLocaleString(locale), unit: unitWord(t, view.unit, left) });
  return t('badges.progress', {
    progress: Math.min(view.progress, view.next).toLocaleString(locale),
    next: view.next.toLocaleString(locale),
    unit: unitWord(t, view.unit, view.next),
  });
}

/** A tier's share of active learners as the rarity line says it: whole percents, and "<1" below one. */
export function formatRarity(percent: number, locale: AppLocale): string {
  return percent < 1 ? `<${(1).toLocaleString(locale)}` : Math.round(percent).toLocaleString(locale);
}

/** 0–1 along the way to the next tier, from the last one reached. */
export const progressFraction = badgeViewFraction;

/** The tier's metal as a class, for the tile's accent. */
export function tierClass(view: Pick<BadgeView, 'tierKey' | 'tier' | 'hidden'>): string {
  if (view.hidden) return 'is-secret';
  return view.tier > 0 && view.tierKey ? `metal-${view.tierKey}` : 'is-locked';
}

/** The tier pips under a tile, as many filled as earned, so the tier is never shown by colour alone. */
export function TierPips({ tier, count }: { tier: number; count: number }): React.JSX.Element | null {
  if (count <= 1) return null;
  return (
    <span className="badge-pips" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`badge-pip${i < tier ? ' is-on' : ''}`} />
      ))}
    </span>
  );
}
