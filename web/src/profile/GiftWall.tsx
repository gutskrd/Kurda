import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GIFT_WALL_SHOWCASE,
  GIFT_WALL_TOP_GIVERS,
  GIVER_SEALS,
  giftWallCount,
  giftWallOrder,
  giverSealSvg,
  plusGiftSvg,
  plusSealSvg,
  type CollectionPerson,
  type GiftWallGiving,
  type GiftWallItem,
  type GiftWallPlus,
  type GiverSealLevel,
  dateTag,
} from '@kurda/shared';
import { useLocale, useT, type Translate } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { Avatar } from '../components/Avatar';
import { CountWords, useCountForms } from '../components/Count';
import { ItemGlyph } from '../shop/ItemGlyph';
import { ItemPicture } from '../shop/ItemPicture';
import { useSvgId } from '../gifts/useSvgId';
import './gift-wall.css';

export interface GiftWallProps {
  /** the gifts received, in any order; the wall puts the most precious first */
  items: readonly GiftWallItem[];
  /** how many different people gave them, where the server says */
  receivedFrom?: number | null;
  /** up to three people who gave the most, as the viewer may see them */
  topGivers?: readonly CollectionPerson[] | null;
  /** the person's own giving: their seal and how many they have given to */
  giving?: GiftWallGiving | null;
  /** Hevalo+ given to them, for the ribbon at the top */
  plus?: GiftWallPlus | null;
  /** a person was opened from the wall, as the sheet closes for their profile */
  onPerson?: (person: CollectionPerson) => void;
}

/** A person as the wall names them: their display name, or their handle. */
const nameOf = (p: CollectionPerson): string => p.displayName ?? p.username;

/** "Gift from Rojda", or from a member the viewer may not see. */
const fromLine = (t: Translate, p: CollectionPerson | null): string => (p ? t('collection.giftFrom', { name: nameOf(p) }) : t('collection.giftFromMember'));

/** Each count's words, and its own wording for one. */
const COUNTED = {
  gifts: ['giftWall.gifts', 'giftWall.gifts.one'],
  fromPeople: ['giftWall.fromPeople', 'giftWall.fromPeople.one'],
  givenTo: ['giftWall.givenTo', 'giftWall.givenTo.one'],
} as const satisfies Record<string, readonly [MessageKey, MessageKey]>;

const counted = (t: Translate, kind: keyof typeof COUNTED, count: number, shown: string): string =>
  count === 1 ? t(COUNTED[kind][1]) : t(COUNTED[kind][0], { count: shown });

/** What each giver's seal means, in the reader's language, under its Kurmancî name. */
const SEAL_MEANING: Readonly<Record<GiverSealLevel, MessageKey>> = {
  1: 'giverSeal.meaning.1',
  2: 'giverSeal.meaning.2',
  3: 'giverSeal.meaning.3',
  4: 'giverSeal.meaning.4',
  5: 'giverSeal.meaning.5',
  6: 'giverSeal.meaning.6',
};

/**
 * The gifts part of a profile's collection, laid out so that being given something reads as an honour: a gold ribbon
 * when someone gave them Hevalo+, how many gifts came from how many people, the most precious three standing on a shelf
 * and the rest beneath, who gave any one of them on a tap, the people who gave the most, and their own giver's seal.
 * It shows only what it is given: a part the server leaves out (a private profile, a giver kept from this viewer, stats
 * an older server does not send) is simply not there.
 */
export function GiftWall({ items, receivedFrom, topGivers, giving, plus, onPerson }: GiftWallProps): React.JSX.Element {
  const t = useT();
  const { short, whole } = useCountForms();
  const shelf = useMemo(() => giftWallOrder(items), [items]);
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = shelf.find((g) => g.sku === picked) ?? null;
  const total = giftWallCount(shelf);
  const showcase = shelf.slice(0, GIFT_WALL_SHOWCASE);
  const rest = shelf.slice(GIFT_WALL_SHOWCASE);
  const givers = (topGivers ?? []).slice(0, GIFT_WALL_TOP_GIVERS);
  const pick = (sku: string): void => setPicked((now) => (now === sku ? null : sku));

  return (
    <div className="gwall">
      {plus && <PlusRibbon plus={plus} onPerson={onPerson} />}

      {shelf.length === 0 ? (
        <p className="gwall-muted">{t('collection.noReceived')}</p>
      ) : (
        <>
          <p className="gwall-tally">
            <b className="gwall-tally-count">
              <CountWords shown={counted(t, 'gifts', total, short(total))} said={counted(t, 'gifts', total, whole(total))} />
            </b>
            {receivedFrom != null && receivedFrom > 0 && <span className="gwall-muted">{counted(t, 'fromPeople', receivedFrom, whole(receivedFrom))}</span>}
          </p>

          <ul className="gwall-shelf">
            {showcase.map((g) => (
              <li key={g.sku}>
                <GiftTile gift={g} big on={g.sku === picked} onPick={() => pick(g.sku)} />
              </li>
            ))}
          </ul>
          {rest.length > 0 && (
            <ul className="gwall-grid">
              {rest.map((g) => (
                <li key={g.sku}>
                  <GiftTile gift={g} on={g.sku === picked} onPick={() => pick(g.sku)} />
                </li>
              ))}
            </ul>
          )}

          <div className="gwall-from" aria-live="polite">
            {chosen ? <GiversOf gift={chosen} onPerson={onPerson} /> : <p className="gwall-muted">{t('giftWall.pick')}</p>}
          </div>
        </>
      )}

      {(givers.length > 0 || giving) && (
        <div className="gwall-cards">
          {givers.length > 0 && <TopGivers people={givers} onPerson={onPerson} />}
          {giving && <SealCard giving={giving} />}
        </div>
      )}
    </div>
  );
}

/** The gold ribbon: Hevalo+ for a month or a year, given by somebody, with their face where the viewer may see them. */
function PlusRibbon({ plus, onPerson }: { plus: GiftWallPlus; onPerson?: (person: CollectionPerson) => void }): React.JSX.Element {
  const t = useT();
  const id = useSvgId('gwplus');
  const seal = useMemo(() => plusSealSvg({ size: 32, idPrefix: id, title: 'Hevalo+' }), [id]);
  const from = plus.from;
  const inner = (
    <>
      <span className="gwall-plus-seal" dangerouslySetInnerHTML={{ __html: seal }} />
      <span className="gwall-plus-text">
        <b>{t(plus.term === 'year' ? 'giftWall.plus.year' : 'giftWall.plus.month')}</b>
        <span dir="auto">{from ? t('gift.from', { name: nameOf(from) }) : t('gift.fromMember')}</span>
      </span>
      {from && <Avatar url={from.avatarUrl} glyphSize={16} />}
    </>
  );
  return from ? (
    <Link to={`/app/users/${from.id}`} className="gwall-plus" onClick={() => onPerson?.(from)}>
      {inner}
    </Link>
  ) : (
    <div className="gwall-plus">{inner}</div>
  );
}

/** One gift on the shelf: its picture, how many came, and on the big shelf its name; Hevalo+ is drawn in its gold. */
function GiftTile({ gift, big = false, on, onPick }: { gift: GiftWallItem; big?: boolean; on: boolean; onPick: () => void }): React.JSX.Element {
  const t = useT();
  const { short, whole } = useCountForms();
  const id = useSvgId('gwgift');
  const plusArt = useMemo(() => (gift.plus ? plusGiftSvg({ term: gift.plus, size: big ? 112 : 72, idPrefix: id, title: '' }) : null), [gift.plus, big, id]);
  const label = gift.count > 1 ? `${gift.name}, ${t('collection.times', { count: whole(gift.count) })}` : gift.name;
  return (
    <button
      type="button"
      className={`gwall-tile${big ? ' is-big' : ''}${gift.plus ? ' is-plus' : ''}${on ? ' is-on' : ''}`}
      aria-pressed={on}
      aria-label={label}
      data-tier={gift.tier}
      onClick={onPick}
    >
      <span className="gwall-art" aria-hidden="true">
        {plusArt ? <span dangerouslySetInnerHTML={{ __html: plusArt }} /> : gift.assetUrl ? <ItemPicture src={gift.assetUrl} /> : <ItemGlyph category={gift.category} />}
      </span>
      {big && (
        // Hevalo+ by its own name, as its gold says the rest
        <span className="gwall-name" dir="auto" aria-hidden="true">
          {gift.plus ? t('profile.premium') : gift.name}
        </span>
      )}
      {gift.count > 1 && (
        <span className="gwall-count" aria-hidden="true">
          {t('collection.times', { count: short(gift.count) })}
        </span>
      )}
    </button>
  );
}

/** Who gave one gift and when, newest first; each opens their profile, and one the viewer may not see is a member. */
function GiversOf({ gift, onPerson }: { gift: GiftWallItem; onPerson?: (person: CollectionPerson) => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { short, whole } = useCountForms();
  const left = gift.count - gift.people.length;
  return (
    <>
      <p className="gwall-from-head">
        <b dir="auto">{gift.plus ? t(gift.plus === 'year' ? 'giftWall.plus.year' : 'giftWall.plus.month') : gift.name}</b>
        {gift.count > 1 && <span className="gwall-muted">{t('collection.times', { count: whole(gift.count) })}</span>}
      </p>
      <ul className="gwall-people">
        {gift.people.map((p, i) => {
          const inside = (
            <>
              <Avatar url={p.person?.avatarUrl ?? null} glyphSize={16} />
              <span className="gwall-person-name" dir="auto">
                {fromLine(t, p.person)}
              </span>
              <span className="gwall-muted">{new Date(p.at).toLocaleDateString(dateTag(locale), { dateStyle: 'medium' })}</span>
            </>
          );
          const person = p.person;
          return (
            <li key={`${person?.id ?? 'member'}-${p.at}-${i}`}>
              {person ? (
                <Link to={`/app/users/${person.id}`} className="gwall-person" onClick={() => onPerson?.(person)}>
                  {inside}
                </Link>
              ) : (
                <span className="gwall-person">{inside}</span>
              )}
            </li>
          );
        })}
      </ul>
      {left > 0 && (
        <p className="gwall-muted">
          <CountWords shown={t('collection.andMore', { count: short(left) })} said={t('collection.andMore', { count: whole(left) })} />
        </p>
      )}
    </>
  );
}

/** The people who gave the most, faces overlapping, their names in a list as the reader's language joins one. */
function TopGivers({ people, onPerson }: { people: readonly CollectionPerson[]; onPerson?: (person: CollectionPerson) => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const names = useMemo(() => {
    const list = people.map(nameOf);
    try {
      return new Intl.ListFormat(locale, { type: 'conjunction' }).format(list);
    } catch {
      return list.join(', ');
    }
  }, [people, locale]);
  return (
    <section className="gwall-card" aria-labelledby="gwall-givers">
      <h3 id="gwall-givers" className="gwall-card-head">
        {t('giftWall.topGivers')}
      </h3>
      <div className="gwall-faces">
        {people.map((p) => (
          <Link key={p.id} to={`/app/users/${p.id}`} className="gwall-face" aria-label={nameOf(p)} onClick={() => onPerson?.(p)}>
            <Avatar url={p.avatarUrl} glyphSize={18} />
          </Link>
        ))}
      </div>
      <p className="gwall-card-line" dir="auto">
        {names}
      </p>
    </section>
  );
}

/** Their giver's seal, its Kurmancî name as written with its meaning, and how many people they have given to. */
function SealCard({ giving }: { giving: GiftWallGiving }): React.JSX.Element {
  const t = useT();
  const { whole } = useCountForms();
  const id = useSvgId('gwseal');
  const seal = GIVER_SEALS[giving.level];
  const meaning = t(SEAL_MEANING[giving.level]);
  const svg = useMemo(() => giverSealSvg({ level: giving.level, size: 72, idPrefix: id, title: `${seal.name}: ${meaning}` }), [giving.level, id, seal.name, meaning]);
  return (
    <section className={`gwall-card gwall-seal-card is-level-${giving.level}`} aria-labelledby="gwall-seal">
      <h3 id="gwall-seal" className="gwall-card-head">
        {t('giftWall.seal')}
      </h3>
      <div className="gwall-seal">
        <span className="gwall-seal-art" dangerouslySetInnerHTML={{ __html: svg }} />
        <span className="gwall-seal-text">
          <b lang="ku">{seal.name}</b>
          <span className="gwall-muted">{meaning}</span>
          <span className="gwall-given">{counted(t, 'givenTo', giving.givenTo, whole(giving.givenTo))}</span>
        </span>
      </div>
    </section>
  );
}
