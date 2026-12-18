import type { ItemCategory, ShopSection } from '@kurda/shared';
import { Skeleton, SkeletonRegion } from '../components/Skeleton';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { SHOP_SECTION_GLYPH } from './sectionGlyphs';
import { SectionHead, SectionTabs } from './SectionTabs';
import './sections.css';

/**
 * The Shop's sections (shared shop-sections.ts) as folder tabs that stay under the top bar (shop/SectionTabs.tsx): the
 * offers, one per kind, the gifts, then the bird and the garden, with a dot on a section holding something new to this
 * device. The gifts are a section even with none on sale, since what is yours there holds the gifts you were sent.
 */

export { SectionPanel, keepBarInPlace } from './SectionTabs';

/** What a section is called on its tab and over its content; a kind keeps the name it has everywhere else. */
export const SECTION_LABEL: Readonly<Record<ShopSection, MessageKey>> = {
  offers: 'shop.section.offers',
  background: 'items.kind.background',
  icon: 'items.kind.icon',
  frame: 'items.kind.frame',
  tag: 'items.kind.tag',
  sticker: 'items.kind.sticker',
  other: 'items.kind.other',
  birdGarden: 'shop.section.birdGarden',
};

/**
 * The Shop's sections with the gifts among them, in the kinds' order, even when none is on sale here: the gifts you
 * were sent and the vault are on that section's side for what is yours. Its place in the shared list is kept where the
 * catalogue does sell some.
 */
export function withGifts(sections: readonly ShopSection[]): ShopSection[] {
  if (sections.includes('sticker')) return [...sections];
  const at = sections.findIndex((s) => s === 'other' || s === 'birdGarden');
  const out = [...sections];
  out.splice(at < 0 ? out.length : at, 0, 'sticker');
  return out;
}

/** Whether a section has a side for what is yours: every kind does, the offers and the bird and garden do not. */
export const hasYoursSide = (section: ShopSection): section is ItemCategory => section !== 'offers' && section !== 'birdGarden';

/** What a section holds and where its things show, in a line at its top; the offers say it in the bundles' own words. */
export const SECTION_ABOUT: Readonly<Record<Exclude<ShopSection, 'offers'>, MessageKey>> = {
  background: 'shop.about.background',
  icon: 'shop.about.icon',
  frame: 'shop.about.frame',
  tag: 'shop.about.tag',
  sticker: 'shop.about.sticker',
  other: 'shop.about.other',
  birdGarden: 'shop.about.birdGarden',
};

/** What a kind's search box is called, since it searches that kind alone. */
export const SECTION_SEARCH: Readonly<Record<ItemCategory, MessageKey>> = {
  background: 'shop.search.background',
  icon: 'shop.search.icon',
  frame: 'shop.search.frame',
  tag: 'shop.search.tag',
  sticker: 'shop.search.sticker',
  other: 'shop.search.other',
};

export function SectionBar({
  sections,
  value,
  fresh,
  onChange,
  idPrefix,
  barRef,
}: {
  sections: readonly ShopSection[];
  value: ShopSection;
  /** The sections holding something new to this device. */
  fresh: ReadonlySet<string>;
  onChange: (section: ShopSection) => void;
  idPrefix: string;
  /** The bar itself, so a switch can keep it in place while the section under it changes. */
  barRef?: React.Ref<HTMLDivElement>;
}): React.JSX.Element {
  const t = useT();
  return (
    <SectionTabs
      sections={sections}
      value={value}
      label={(section) => t(SECTION_LABEL[section])}
      glyph={(section) => SHOP_SECTION_GLYPH[section]}
      named={(section) => (fresh.has(section) ? t('shop.section.new', { section: t(SECTION_LABEL[section]) }) : undefined)}
      dot={(section) => fresh.has(section)}
      onChange={onChange}
      idPrefix={idPrefix}
      listLabel={t('shop.sections')}
      barRef={barRef}
    />
  );
}

/** The bar's place while the catalogue loads, in the tabs' own shape so nothing moves when they arrive. */
export function SectionBarSkeleton(): React.JSX.Element {
  return (
    <div className="shop-sections" aria-hidden="true">
      <div className="shop-section-tabs">
        {Array.from({ length: 6 }, (_, i) => (
          <span className="shop-section-tab" key={i}>
            <Skeleton w={24} h={24} radius={6} className="shop-section-glyph" />
          </span>
        ))}
      </div>
    </div>
  );
}

/** A section's place while the catalogue loads: its name and line, the toolbar, the count and a grid of cards, in their own classes. */
export function SectionSkeleton({ count = 9 }: { count?: number }): React.JSX.Element {
  const t = useT();
  return (
    <SkeletonRegion label={t('shop.loading')}>
      <div className="shop-section-head">
        <span className="shop-section-title">
          <Skeleton line w={120} />
        </span>
        <p className="shop-section-about">
          <Skeleton line w="58%" />
        </p>
      </div>
      <div className="item-toolbar">
        <div className="item-search">
          <div className="input item-search-input" />
        </div>
        <div className="item-sort">
          <span className="item-sort-label">
            <Skeleton line w={30} />
          </span>
          <div className="input item-sort-select" style={{ width: 172 }} />
        </div>
        <span className="item-toggle">
          <Skeleton w={18} h={18} radius={4} />
          <Skeleton line w={112} />
        </span>
      </div>
      <div className="item-results">
        <p className="item-results-count">
          <Skeleton line w={64} />
        </p>
      </div>
      <div className="shop-grid">
        {Array.from({ length: count }, (_, i) => (
          <figure className="shop-tile" key={i}>
            <div className="shop-pic">
              <Skeleton className="shop-thumb" style={{ height: 'auto' }} />
              <div className="price-edge">
                <Skeleton className="skeleton-btn skeleton-btn-sm" style={{ width: 72 }} />
              </div>
            </div>
            <figcaption className="shop-caption">
              <span className="shop-words">
                <span className="shop-name">
                  <Skeleton line w="64%" />
                </span>
                <span className="shop-desc">
                  <Skeleton line w="80%" />
                </span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** The bundles' place while they are read: their heading's line and a row of cards. */
export function OffersSkeleton(): React.JSX.Element {
  const t = useT();
  return (
    <SkeletonRegion label={t('shop.loading')} className="bundle-row">
      <p className="friend-heading">
        <Skeleton line w={96} />
      </p>
      <p className="muted bundle-row-sub">
        <Skeleton line w="62%" />
      </p>
      <div className="bundle-track">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="bundle-card" h={300} />
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** A section's name and the line saying what it holds, at its top; the offers say it in the bundles' own words. */
export function ShopSectionHead({ section }: { section: ShopSection }): React.JSX.Element {
  const t = useT();
  return <SectionHead title={t(SECTION_LABEL[section])} about={section === 'offers' ? undefined : t(SECTION_ABOUT[section])} />;
}
