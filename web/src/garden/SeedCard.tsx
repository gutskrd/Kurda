import {
  GARDEN_KINDS,
  GARDEN_MOST,
  grownPictureOf,
  seedSectionOf,
  zerPriceOf,
  type GardenKey,
  type GardenPay,
  type KeepsakeKey,
  type MyGarden,
} from '@kurda/shared';
import { Button } from '../components/Button';
import { Drop } from '@phosphor-icons/react/dist/icons/Drop';
import { named } from '../components/icon-kit';
import { CheckIcon, CoinIcon, GemIcon, LockIcon } from '../components/icons';
import { MedalIcon } from '../components/icons-more';
import { useDigits, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { pictureUrl } from './pictures';
import { kindAbout, kindNamed } from './names';

/**
 * One kind on Hamo's stall as a card led by its grown picture in a tinted well, with one price as a pill on the well's
 * lower edge that buys it (Zêr where an adult may pay either way, and then the gem price as a small pill at the card's
 * foot, so two prices never stack), then its name and one short line of what helps in choosing it: the gems it
 * gathers a day or the buckets it needs, and how many the garden has of the most it holds. A keepsake's pill is a
 * medal until it is earned and a check after; a kind that opens after the first week wears a lock in the price's place
 * and has nothing to press.
 */

/** The water a kind drinks to grow, drawn as the outline set's drop beside the number of buckets. */
const DropGlyph = named(Drop, 14);

/** What earns each keepsake, said plainly. */
const EARNED_BY: Record<KeepsakeKey, MessageKey> = {
  flag: 'garden.keepsake.flag',
  kilim: 'garden.keepsake.kilim',
  sunStone: 'garden.keepsake.sunStone',
  awardCup: 'garden.keepsake.awardCup',
  appleCup: 'garden.keepsake.appleCup',
  fireBowl: 'garden.keepsake.fireBowl',
  mesk: 'garden.keepsake.cart',
  destar: 'garden.keepsake.cart',
  sindoq: 'garden.keepsake.cart',
  kani: 'garden.keepsake.circle',
  pir: 'garden.keepsake.circle',
  colan: 'garden.keepsake.circle',
  kepir: 'garden.keepsake.circle',
  tevn: 'garden.keepsake.circle',
  kevokxane: 'garden.keepsake.circle',
  koz: 'garden.keepsake.circle',
  kela: 'garden.keepsake.circle',
};

/** The grown picture on its soft tile, with what sits on its lower edge: the prices, a keepsake's state, or a lock. */
function SeedPicture({ kind, children }: { kind: GardenKey; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="garden-shop-pic">
      <span className="garden-shop-tile">
        <img src={pictureUrl(grownPictureOf(kind))} alt="" className="garden-shop-art" loading="lazy" />
      </span>
      <div className="price-edge">{children}</div>
    </div>
  );
}

/** The name, and under it the meaning on one line, as every card on the stall opens. */
function SeedName({ kind }: { kind: GardenKey }): React.JSX.Element {
  const t = useT();
  const kindName = kindNamed(t, kind);
  return (
    <>
      <span className="garden-shop-name">{kindName.name}</span>
      {kindName.meaning && (
        <span className="garden-shop-meaning" title={kindName.meaning}>
          {kindName.meaning}
        </span>
      )}
    </>
  );
}

/** One figure on a card's short line: an icon and a number to see, the whole sentence to hear and to hover. */
export function SeedStat({ icon, shown, words, className }: { icon?: React.ReactNode; shown: string; words: string; className?: string }): React.JSX.Element {
  return (
    <span className={`garden-shop-stat${className ? ` ${className}` : ''}`} title={words}>
      <span className="garden-shop-stat-face" aria-hidden="true">
        {icon}
        {shown}
      </span>
      <span className="sr-only">{words}</span>
    </span>
  );
}

/**
 * A kind's short line, which never wraps: the gems it gathers on a learning day or else the buckets it drinks to grow,
 * and, while it is on sale, how many the garden has of the most it can hold.
 */
function SeedLine({ kind, owned, number }: { kind: GardenKey; owned: number | null; number: (n: number) => string }): React.JSX.Element | null {
  const t = useT();
  const digits = useDigits();
  const kindOf = GARDEN_KINDS[kind];
  const most = GARDEN_MOST[kind];
  const enough = owned !== null && owned >= most;
  if (kindOf.yields === 0 && kindOf.drops === 0 && owned === null) return null;
  return (
    <p className="garden-shop-line">
      {kindOf.yields > 0 ? (
        <SeedStat icon={<GemIcon size={14} />} shown={digits(`+${number(kindOf.yields)}`)} words={t('garden.daily.chip', { count: number(kindOf.yields) })} />
      ) : (
        kindOf.drops > 0 && <SeedStat icon={<DropGlyph size={14} />} shown={number(kindOf.drops)} words={t('garden.shop.drops', { count: number(kindOf.drops) })} />
      )}
      {owned !== null && (
        <SeedStat
          className={enough ? 'is-enough' : undefined}
          shown={`${number(owned)}/${number(most)}`}
          words={enough ? t('garden.shop.enough') : t('garden.shop.owned', { count: number(owned), most: number(most) })}
        />
      )}
    </p>
  );
}

/** A keepsake's way to be earned and a decoration's purpose, the facts no figure says. */
function SeedFact({ kind }: { kind: GardenKey }): React.JSX.Element | null {
  const t = useT();
  switch (seedSectionOf(kind)) {
    case 'keepsakes':
      return <span className="garden-shop-fact">{t(EARNED_BY[kind as KeepsakeKey])}</span>;
    case 'decor':
      return <span className="garden-shop-fact">{kindAbout(t, kind)}</span>;
    default:
      return null;
  }
}

export function SeedCard({
  kind,
  garden,
  busy,
  number,
  onBuy,
}: {
  kind: GardenKey;
  garden: MyGarden;
  busy: string | null;
  number: (n: number) => string;
  onBuy: (kind: GardenKey, pay: GardenPay) => void;
}): React.JSX.Element {
  const t = useT();
  const kindOf = GARDEN_KINDS[kind];
  const kindName = kindNamed(t, kind);
  const keepsake = kindOf.family === 'keepsake';
  const purse = kindOf.currency === 'zer' ? garden.zer : garden.gewher;
  const short = Math.max(0, kindOf.price - purse);
  const owned = garden.things.filter((x) => x.kind === kind).length;
  const enough = owned >= GARDEN_MOST[kind];
  const inZer = garden.zerBuys ? zerPriceOf(kind) : null;
  const zerShort = inZer === null ? 0 : Math.max(0, inZer - garden.zer);
  const held = keepsake && owned > 0;
  // An adult who may pay either way sees the Zêr price on the picture and the gem price at the card's foot.
  const gemsPill = (
    <Button
      size="sm"
      className={inZer !== null ? 'price-pill alt-pill' : 'price-pill'}
      variant={inZer === null && short === 0 && !enough ? 'primary' : 'secondary'}
      busy={busy === `buy:${kind}`}
      disabled={enough || short > 0}
      whyDisabled={
        enough
          ? t('garden.shop.enough')
          : kindOf.currency === 'zer'
            ? t('garden.shop.shortZer', { count: number(short) })
            : t('garden.shop.short', { count: number(short) })
      }
      aria-label={
        kindOf.currency === 'zer'
          ? t('garden.shop.buyNamedZer', { name: kindName.name, price: number(kindOf.price) })
          : t('garden.shop.buyNamedGems', { name: kindName.name, price: number(kindOf.price) })
      }
      onClick={() => onBuy(kind, kindOf.currency === 'zer' ? 'zer' : 'gewher')}
    >
      {kindOf.currency === 'zer' ? <CoinIcon size={inZer !== null ? 14 : 16} /> : <GemIcon size={inZer !== null ? 14 : 16} />}
      {number(kindOf.price)}
    </Button>
  );
  const zerPill = inZer !== null && (
    <Button
      size="sm"
      className="price-pill"
      variant={zerShort === 0 && !enough ? 'primary' : 'secondary'}
      busy={busy === `buy:${kind}:zer`}
      disabled={enough || zerShort > 0}
      whyDisabled={enough ? t('garden.shop.enough') : t('garden.shop.shortZer', { count: number(zerShort) })}
      aria-label={t('garden.shop.buyNamedZer', { name: kindName.name, price: number(inZer) })}
      onClick={() => onBuy(kind, 'zer')}
    >
      <CoinIcon size={16} />
      {number(inZer)}
    </Button>
  );
  return (
    <li className="garden-shop-card">
      <SeedPicture kind={kind}>
        {keepsake ? (
          <span className={`edge-note${held ? ' is-held' : ''}`} title={held ? t('garden.keepsake.held') : t('garden.keepsake.earn')}>
            {held ? <CheckIcon size={18} /> : <MedalIcon size={18} />}
            <span className="sr-only">{held ? t('garden.keepsake.held') : t('garden.keepsake.earn')}</span>
          </span>
        ) : (
          zerPill || gemsPill
        )}
      </SeedPicture>
      <div className="garden-shop-words">
        <SeedName kind={kind} />
        <SeedLine kind={kind} owned={keepsake ? null : owned} number={number} />
        <SeedFact kind={kind} />
      </div>
      {!keepsake && zerPill && <div className="card-foot">{gemsPill}</div>}
    </li>
  );
}

/** A kind that opens after the first week: shown so the learner knows it is coming, with a lock where its price will be. */
export function LockedSeedCard({ kind, number }: { kind: GardenKey; number: (n: number) => string }): React.JSX.Element {
  const t = useT();
  return (
    <li className="garden-shop-card is-locked">
      <SeedPicture kind={kind}>
        <span className="edge-note garden-shop-lock">
          <LockIcon size={16} />
          <span className="sr-only">{t('garden.shop.locked')}</span>
        </span>
      </SeedPicture>
      <div className="garden-shop-words">
        <SeedName kind={kind} />
        <SeedLine kind={kind} owned={null} number={number} />
      </div>
    </li>
  );
}
