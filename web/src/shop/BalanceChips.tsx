/**
 * What the learner holds, as small chips at the end of a shop's title row (pages/Shop.tsx, garden/SeedShop.tsx): the
 * coin or gem and a short count to see, and the whole sentence to hear, so the heading stays one line.
 */
import { compactCount } from '@kurda/shared';
import { CoinIcon, GemIcon } from '../components/icons';
import { useLocale } from '../i18n/I18nProvider';
import './sections.css';

/** One balance: a short count can read 1.6K, so the exact sum is in its title and its spoken words. */
export function BalanceChip({ coin, count, words, className }: { coin: 'zer' | 'gems'; count: number; words: string; className?: string }): React.JSX.Element {
  const locale = useLocale();
  return (
    <span className={`balance-chip${className ? ` ${className}` : ''}`} title={words}>
      {coin === 'zer' ? <CoinIcon size={16} /> : <GemIcon size={16} />}
      <span aria-hidden="true">{compactCount(count, locale)}</span>
      <span className="sr-only">{words}</span>
    </span>
  );
}

/** A heading with the balances at its end; on a narrow screen the chips go under it rather than squeeze its words. */
export function TitleWithBalance({ title, children }: { title: React.ReactNode; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="title-with-balance">
      {title}
      <p className="balance-chips">{children}</p>
    </div>
  );
}
