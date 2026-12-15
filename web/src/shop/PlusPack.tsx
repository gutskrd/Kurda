/**
 * Hevalo+'s royal set as the first pack in the shop's Bundles row (`GET /shop`'s `members`, shared plus.ts): the same
 * card as a bundle, with what it is to the viewer where a price would be, since it is never sold. With it comes the
 * golden pen-pal bird, chosen under the letters window rather than worn from here. A member can wear the whole set at
 * once; anyone else sees it locked, and only a known adult who could join is shown the way to Hevalo+.
 */
import { LETTER_BIRD_GOLD, PLUS_TAG_SKU, shopItemDescription, type BundleView } from '@kurda/shared';
import { Link } from 'react-router-dom';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { LockIcon, MembersIcon } from '../components/icons';
import { BirdBadge } from '../letters/LetterParts';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { PublicProfile, ShopItem } from '../lib/types';
import { BundleShowcase } from './Bundles';
import { PartArt } from './BundleSheet';

/** The royal set as a bundle's parts, so it is drawn as one; it has no gifts and no price. */
export type RoyalSet = Pick<BundleView, 'parts' | 'gifts'>;

/** Where the viewer stands with the set: wearing all of it, a member who could put it on, or not a member. */
export type RoyalState = 'wearing' | 'member' | 'locked';

const ORDER = ['background', 'frame', 'icon', 'tag'];

/**
 * What each piece is, in the reader's language: the stored words only translate the Kurmancî name, which leaves a
 * Kurmancî reader nothing under it.
 */
const PART_WORDS = {
  icon: 'bundle.plus.part.icon',
  frame: 'bundle.plus.part.frame',
  background: 'bundle.plus.part.background',
  tag: 'bundle.plus.part.tag',
} as const;

const partWords = (category: string): (typeof PART_WORDS)[keyof typeof PART_WORDS] | null =>
  category in PART_WORDS ? PART_WORDS[category as keyof typeof PART_WORDS] : null;

/** The royal set from `GET /shop`'s `members`, in a bundle's order; null when there is none to show. */
export function royalSet(members: readonly ShopItem[] | undefined): RoyalSet | null {
  const parts = (members ?? [])
    .filter((m) => ORDER.includes(m.category))
    .sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category))
    .map((m) => ({ sku: m.sku, name: m.name, description: m.description, category: m.category, price: 0, assetUrl: m.assetUrl, owned: false }));
  return parts.length > 0 ? { parts, gifts: [] } : null;
}

/** Whether a profile wears every part of the set. */
export function wearsAll(set: RoyalSet, profile: Pick<PublicProfile, 'background' | 'icon' | 'frameSku' | 'tag'>): boolean {
  const worn: Record<string, string | null | undefined> = {
    background: profile.background?.sku,
    icon: profile.icon?.sku,
    frame: profile.frameSku,
    tag: profile.tag?.sku,
  };
  return set.parts.every((p) => worn[p.category] === p.sku);
}


/** What the set is to this viewer, in one line. */
function RoyalLine({ state }: { state: RoyalState }): React.JSX.Element {
  const t = useT();
  if (state === 'wearing') return <span className="shop-owned bundle-plus-state">{t('bundle.wearing')}</span>;
  if (state === 'member') return <p className="bundle-owned">{t('bundle.plus.yours')}</p>;
  return (
    <p className="bundle-plus-locked">
      <LockIcon size={16} aria-hidden="true" />
      {t('bundle.plus.locked')}
    </p>
  );
}

/** The card at the start of the Bundles row. */
export function PlusPackCard({ set, state, onOpen }: { set: RoyalSet; state: RoyalState; onOpen: () => void }): React.JSX.Element {
  const t = useT();
  const title = t('bundle.plus.name');
  return (
    <article className="bundle-card" aria-labelledby="bundle-plus">
      <BundleShowcase bundle={set} />
      <div className="bundle-card-body">
        <div className="bundle-card-head">
          <h3 className="bundle-name" id="bundle-plus">
            {title}
          </h3>
        </div>
        <p className="bundle-title">{t('bundle.plus.title')}</p>
        <RoyalLine state={state} />
        <Button size="sm" variant="secondary" onClick={onOpen} aria-label={t('bundle.openNamed', { name: title })}>
          {t('bundle.open')}
        </Button>
      </div>
    </article>
  );
}

/**
 * The set opened: every part with its name and meaning, and nothing to pay. A member wears it from here; anyone else
 * is told it is for members, and a known adult who could join (`offerPlus`) is given the way to Hevalo+.
 */
export function PlusPackSheet({
  set,
  open,
  state,
  offerPlus,
  onWear,
  onClose,
}: {
  set: RoyalSet;
  open: boolean;
  state: RoyalState;
  offerPlus: boolean;
  onWear: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const title = t('bundle.plus.name');
  return (
    <Modal open={open} onClose={onClose} label={title}>
      <div className="bundle-sheet">
        <BundleShowcase bundle={set} size="large" />
        <h2 className="bundle-sheet-name">{title}</h2>
        <p className="bundle-story">{t('bundle.plus.story')}</p>

        <h3 className="bundle-sheet-heading">{t('bundle.inside')}</h3>
        <ul className="bundle-parts">
          {set.parts.map((p) => {
            const words = partWords(p.category);
            const meaning = words ? t(words) : shopItemDescription(p, locale);
            return (
              <li key={p.sku} className={`bundle-part bundle-part-${p.category}`}>
                <span className="bundle-part-art" aria-hidden="true">
                  <PartArt part={p} />
                </span>
                <span className="bundle-part-words">
                  <span className="bundle-part-name" lang={p.sku === PLUS_TAG_SKU ? undefined : 'ku'}>
                    {p.name}
                  </span>
                  {meaning && <span className="bundle-part-desc">{meaning}</span>}
                </span>
              </li>
            );
          })}
          <li className="bundle-part bundle-part-bird">
            <span className="bundle-part-art" aria-hidden="true">
              <BirdBadge bird={LETTER_BIRD_GOLD} size={52} />
            </span>
            <span className="bundle-part-words">
              <span className="bundle-part-name">{t('letters.bird.gold')}</span>
              <span className="bundle-part-desc">{t('bundle.plus.part.bird')}</span>
            </span>
          </li>
        </ul>

        <div className="bundle-plus-foot">
          {state === 'member' ? (
            <Button onClick={onWear}>{t('bundle.wearAll')}</Button>
          ) : (
            <RoyalLine state={state} />
          )}
          {state === 'locked' && offerPlus && (
            <Link to="/app/plus?from=looks" className="btn btn-secondary">
              <MembersIcon size={16} />
              {t('shop.plus.see')}
            </Link>
          )}
        </div>
      </div>
    </Modal>
  );
}
