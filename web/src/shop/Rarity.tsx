/**
 * An item's step on the price ladder: as a word where there is room (a bundle's parts), and on a card's picture as a
 * small round mark, a crown for a masterwork and a diamond for a rare one, which fits the narrowest card whole.
 */
import { itemRarity, type Rarity } from '@kurda/shared';
import { Crown } from '@phosphor-icons/react/dist/icons/Crown';
import { Diamond } from '@phosphor-icons/react/dist/icons/Diamond';
import { named } from '../components/icon-kit';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';

const CrownGlyph = named(Crown, 16);
const DiamondGlyph = named(Diamond, 16);

const LABEL: Readonly<Record<Rarity, MessageKey>> = {
  classic: 'shop.rarity.classic',
  fine: 'shop.rarity.fine',
  rare: 'shop.rarity.rare',
  masterwork: 'shop.rarity.masterwork',
};

/** An item's step on the price ladder, as a small word in ink (a masterwork's in gold); nothing for what the ladder does not price. */
export function RarityLabel({ item }: { item: { sku?: string; category: string; price: number } }): React.JSX.Element | null {
  const t = useT();
  const rarity = itemRarity(item);
  if (!rarity) return null;
  return <span className={`rarity rarity-${rarity}`}>{t(LABEL[rarity])}</span>;
}

/** A rare or masterwork item's step as a mark on its picture, named by its word to hover and to hear. */
export function RarityMark({ item }: { item: { sku?: string; category: string; price: number } }): React.JSX.Element | null {
  const t = useT();
  const rarity = itemRarity(item);
  if (rarity !== 'rare' && rarity !== 'masterwork') return null;
  const word = t(LABEL[rarity]);
  return (
    <span className={`rarity-mark rarity-${rarity}`} title={word}>
      {rarity === 'masterwork' ? <CrownGlyph size={16} weight="fill" /> : <DiamondGlyph size={16} weight="fill" />}
      <span className="sr-only">{word}</span>
    </span>
  );
}
