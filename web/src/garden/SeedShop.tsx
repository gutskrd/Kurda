import { useEffect, useRef, useState } from 'react';
import {
  GARDEN_WEEK,
  GARDEN_WEEK_DAYS,
  pickSeedSection,
  seedShelf,
  seedShopOpensIn,
  seedShopSections,
  type GardenKey,
  type GardenPay,
  type MyGarden,
  type SeedShopFor,
  type SeedShopSection,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { BalanceChip, TitleWithBalance } from '../shop/BalanceChips';
import { useIdPrefix } from '../shop/ItemBrowser';
import { SEED_SECTION_GLYPH } from '../shop/sectionGlyphs';
import { SectionHead, SectionPanel, SectionTabs, keepBarInPlace } from '../shop/SectionTabs';
import { Keeper } from './Keeper';
import { PotionShelf } from './PotionShelf';
import { LockedSeedCard, SeedCard } from './SeedCard';
import './seedShop.css';

/**
 * Hamo's seed shop, in sections (shared garden-shop.ts) under folder tabs that stay at the sheet's top: crops that
 * gather gems, flowers, trees, decorations, keepsakes and potions, each a grid of picture-led cards. Through the first
 * week of learning a section also shows, locked under its own header, what opens when the week is done. Adults may pay
 * for a decoration in Zêr instead, and only they are offered the rare trees, which cost Zêr alone. The section last
 * chosen is remembered on this device.
 */

/** What a section is called on its tab; a kind keeps the name the garden gives it elsewhere. */
const SECTION_LABEL: Readonly<Record<SeedShopSection, MessageKey>> = {
  crops: 'garden.use.harvest',
  flowers: 'garden.family.flower',
  trees: 'garden.family.tree',
  decor: 'garden.family.thing',
  keepsakes: 'garden.family.keepsake',
  potions: 'garden.shop.section.potions',
};

/** The line at a section's top; potions say what a potion does. */
const SECTION_ABOUT: Readonly<Record<SeedShopSection, MessageKey>> = {
  crops: 'garden.shop.harvestSub',
  flowers: 'garden.shop.decorationSub',
  trees: 'garden.shop.decorationSub',
  decor: 'garden.shop.decorationSub',
  keepsakes: 'garden.shop.keepsakesSub',
  potions: 'potions.does',
};

/** Where this device keeps the seed section last chosen. */
const SECTION_KEY = 'hevalo_seed_section';

function rememberedSection(): string | null {
  try {
    return localStorage.getItem(SECTION_KEY);
  } catch {
    return null;
  }
}

function rememberSection(section: SeedShopSection): void {
  try {
    localStorage.setItem(SECTION_KEY, section);
  } catch {
    // Remembering is a convenience; a blocked store opens the first section next time.
  }
}

export function SeedShop({
  garden,
  busy,
  failed,
  number,
  opening = null,
  onBuy,
  onGems,
}: {
  garden: MyGarden;
  busy: string | null;
  /** why the last purchase was refused, said here where the eye is rather than behind the sheet */
  failed: string | null;
  number: (n: number) => string;
  /** The section to open on, when the stall was opened for something in it; else the one last chosen here. */
  opening?: SeedShopSection | null;
  onBuy: (kind: GardenKey, pay: GardenPay) => void;
  /** The gem balance after a potion was bought here. */
  onGems: (gewher: number) => void;
}): React.JSX.Element {
  const t = useT();
  const ids = useIdPrefix('seeds');
  const [wanted, setWanted] = useState<string | null>(() => opening ?? rememberedSection());
  const { user } = useAuth();
  const child = user?.kind === 'child';
  const who: SeedShopFor = { days: garden.days, today: garden.today, zerBuys: garden.zerBuys, child };
  const sections = seedShopSections(who);
  const active = pickSeedSection(wanted, sections);
  const bar = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const switched = useRef(false);

  useEffect(() => {
    if (!switched.current) return;
    switched.current = false;
    keepBarInPlace(bar.current, panel.current, bar.current?.closest<HTMLElement>('.sheet-panel') ?? null);
  }, [active]);

  function choose(next: SeedShopSection): void {
    if (next === active) return;
    switched.current = true;
    rememberSection(next);
    setWanted(next);
  }

  const shelf = seedShelf(active, who);
  const opensIn = seedShopOpensIn(garden.days);
  const days = garden.days ?? GARDEN_WEEK_DAYS;
  // These cards carry a sentence, which a third of a phone is too narrow for.
  const wordy = active === 'keepsakes' || active === 'decor';
  const card = (kind: GardenKey): React.JSX.Element => <SeedCard key={kind} kind={kind} garden={garden} busy={busy} number={number} onBuy={onBuy} />;

  return (
    <div className="garden-sheet garden-shop">
      {/* What you hold sits by the title; what opens after the first week is said by the header over those kinds. */}
      <TitleWithBalance title={<h2 className="garden-sheet-title">{t('garden.shop.title')}</h2>}>
        <BalanceChip coin="gems" count={garden.gewher} words={t('garden.gems', { count: number(garden.gewher) })} />
        {garden.zerBuys && <BalanceChip coin="zer" count={garden.zer} words={t('garden.zer', { count: number(garden.zer) })} />}
      </TitleWithBalance>
      <Keeper who="hamo">
        {/* A child earns gems from its garden alone: no chests, daily claim or leagues. */}
        <p className="garden-sheet-sub">{t(child ? 'garden.shop.paidWithChild' : 'garden.shop.paidWith')}</p>
      </Keeper>
      {failed && (
        <p className="garden-failed" role="alert">
          {failed}
        </p>
      )}
      <SectionTabs
        sections={sections}
        value={active}
        label={(section) => t(SECTION_LABEL[section])}
        glyph={(section) => SEED_SECTION_GLYPH[section]}
        onChange={choose}
        idPrefix={ids}
        listLabel={t('garden.shop.sections')}
        barRef={bar}
        inSheet
      />
      <SectionPanel idPrefix={ids} section={active} panelRef={panel} className="garden-shop-section">
        <SectionHead
          level={3}
          title={t(SECTION_LABEL[active])}
          about={
            <>
              {t(SECTION_ABOUT[active])}
              {garden.zerBuys && (active === 'flowers' || active === 'trees' || active === 'decor') && <span> {t('garden.shop.orZer')}</span>}
            </>
          }
        />
        {active === 'potions' ? (
          <PotionShelf gewher={garden.gewher} number={number} onGems={onGems} />
        ) : (
          <>
            {shelf.open.length > 0 && <ul className={`garden-shop-grid${wordy ? ' is-wordy' : ''}`}>{shelf.open.map(card)}</ul>}
            {opensIn > 0 && shelf.locked.length > 0 && (
              <section className="garden-shop-later" aria-labelledby={`${ids}-later`}>
                {/* A header across the row, as the stall marks a shelf still to open. */}
                <h4 id={`${ids}-later`} className="garden-shop-later-title">
                  {t('garden.shop.lockedTitle')}
                </h4>
                <WeekProgress days={days} number={number} />
                <ul className={`garden-shop-grid${wordy ? ' is-wordy' : ''}`}>
                  {shelf.locked.map((kind) => (
                    <LockedSeedCard key={kind} kind={kind} number={number} />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
        {/* Rules that hold whatever is bought, so nobody wonders whether something can die. */}
        <p className="garden-shop-note">{t('garden.shop.note')}</p>
      </SectionPanel>
    </div>
  );
}

/** How far through the first week of learning, in words and a slim line; it counts days learned, never time left. */
function WeekProgress({ days, number }: { days: number; number: (n: number) => string }): React.JSX.Element {
  const t = useT();
  const total = GARDEN_WEEK.shop;
  const share = Math.min(1, Math.max(0, days / total));
  return (
    <div className="garden-shop-progress">
      <p className="garden-shop-progress-words">{t('garden.shop.weekProgress', { days: number(days), total: number(total) })}</p>
      <span className="garden-shop-progress-line" aria-hidden="true">
        <span style={{ inlineSize: `${Math.round(share * 100)}%` }} />
      </span>
    </div>
  );
}
