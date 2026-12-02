import { useMemo } from 'react';
import { GIVER_SEALS, badgeRow, giverSealSvg, isGiverSealLevel, type BadgeRowItem, type GiverSealLevel, type ShowcaseBadge, type LeagueTier, type TreeGlimpse } from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';
import { useSvgId } from '../gifts/useSvgId';
import { MedalIcon } from '../components/icons';
import { Medal } from '../badges/parts';
import { LeagueEmblem } from '../ranks/art';
import { TreeArt } from '../tree/TreeArt';
import './collection.css';

/** The pictures in the row: small, so the row stays lighter than the name, and still easy to tell apart. */
const ICON = 26;

/** One picture of the row, decorative: the pill's own name says what it holds. */
function RowArt({ item }: { item: BadgeRowItem }): React.JSX.Element {
  if (item.kind === 'league') return <LeagueEmblem tier={item.tier} size={ICON} title="" />;
  if (item.kind === 'tree') return <TreeArt species={item.tree.species} stage={item.tree.stage} health={item.tree.health} size={ICON} />;
  return <Medal view={item.badge} size={ICON} shine={false} bare />;
}

/** Their giver's seal at the row's end, as small as the badges, which their gift wall shows large. */
function SealArt({ level }: { level: GiverSealLevel }): React.JSX.Element {
  const id = useSvgId('bdgseal');
  const markup = useMemo(() => ({ __html: giverSealSvg({ level, size: ICON, idPrefix: id, title: '' }) }), [level, id]);
  return <span className="bdg-pill-icon bdg-pill-seal" dangerouslySetInnerHTML={markup} />;
}

/**
 * The badge row beside a profile's handle: the league, the tree and the badges in a quiet row, without their tier
 * marks, "+N" for the rest as a muted count, and their giver's seal at the end once they have given anyone a gift, the
 * whole row one press that opens the profile's collection. Somebody with nothing to show has none; your own shows a
 * quiet one, since the collection also shows what there is to earn.
 */
export function BadgePill({
  league,
  tree,
  badges,
  own = false,
  giverSeal,
  title,
  onOpen,
}: {
  league?: LeagueTier | null;
  tree?: TreeGlimpse | null;
  /** earned badges in the order they show (`badgesInOrder`) */
  badges: readonly ShowcaseBadge[];
  own?: boolean;
  /** their giver's seal, 1 to 6, where the server shows it */
  giverSeal?: number | null;
  /** the collection's name, "Your collection" or "Hamo’s collection", which the pill is named after */
  title: string;
  onOpen: () => void;
}): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const { shown, more } = badgeRow({ league, tree, badges });
  const seal = giverSeal != null && isGiverSealLevel(giverSeal) ? giverSeal : null;
  if (shown.length === 0 && !seal && !own) return null;
  const said = [
    `${title}, ${t('profile.badges')}: ${badges.length.toLocaleString(locale)}`,
    ...(seal ? [`${t('giftWall.seal')}: ${GIVER_SEALS[seal].name}`] : []),
  ].join(', ');
  return (
    <button type="button" className={`chip bdg-pill${shown.length === 0 && !seal ? ' is-quiet' : ''}`} aria-haspopup="dialog" aria-label={said} onClick={onOpen}>
      {shown.length === 0 && !seal ? (
        <>
          <MedalIcon size={16} />
          <span>{t('profile.badges')}</span>
        </>
      ) : (
        <span className="bdg-pill-art" aria-hidden="true">
          {shown.map((item) => (
            <span key={item.kind === 'badge' ? item.badge.key : item.kind} className="bdg-pill-icon">
              <RowArt item={item} />
            </span>
          ))}
        </span>
      )}
      {more > 0 && (
        // "+7" reads the same way round in every direction.
        <span className="bdg-pill-more" aria-hidden="true" dir="ltr">
          +{more.toLocaleString(locale)}
        </span>
      )}
      {seal && (
        <span className="bdg-pill-art" aria-hidden="true">
          <SealArt level={seal} />
        </span>
      )}
    </button>
  );
}
