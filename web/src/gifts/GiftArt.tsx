import { useCallback, useMemo, type CSSProperties, type ReactNode } from 'react';
import { PLUS_GIFT_ART, compactCount, giftArtKey, plusGiftSvg, type PlusGiftId } from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';
import { ItemGlyph } from '../shop/ItemGlyph';
import { ItemPicture } from '../shop/ItemPicture';
import { GiftLoopArt } from './GiftLoop';
import { scatter } from './motion';
import { useSvgId } from './useSvgId';

/**
 * The gift moments' pictures: the wrapped box (GiftBox.tsx, drawn in shared art/gift-box.ts), the night sky a grand
 * gift opens on, and the item itself, with its count when several were given and its name always said with its count.
 * The pictures are decorative (aria-hidden); the surrounding words say what happens.
 */
export { GiftBox, type GiftBoxMotion } from './GiftBox';
export { useSvgId } from './useSvgId';

/**
 * The night a grand gift opens on: a sky of stars that come out one by one and a slow glow rising behind the gift, in
 * the stage's own gold (`--stage-gold`); CSS twinkles it, and under Reduce Motion it is simply there.
 */
export function NightSky({ className }: { className?: string }): React.JSX.Element {
  const glow = useSvgId('skyglow');
  const stars = Array.from({ length: 46 }, (_, i) => ({
    x: Math.round(scatter(i, 11) * 1000) / 10,
    y: Math.round(scatter(i, 13) * 900) / 10,
    r: 0.1 + scatter(i, 17) * 0.22,
    delay: Math.round(scatter(i, 19) * 1800),
  }));
  return (
    <svg className={`night-sky${className ? ` ${className}` : ''}`} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        {/* the stage's lamp gold, the same in both schemes, fading into the night */}
        <radialGradient id={glow} cx="0.5" cy="0.55" r="0.5">
          <stop offset="0" style={{ stopColor: 'var(--stage-gold)', stopOpacity: 0.5 }} />
          <stop offset="1" style={{ stopColor: 'var(--stage-gold)', stopOpacity: 0 }} />
        </radialGradient>
      </defs>
      <circle className="night-sky-glow" cx="50" cy="55" r="48" fill={`url(#${glow})`} />
      {stars.map((star, i) => (
        <circle key={i} className="night-sky-star" cx={star.x} cy={star.y} r={star.r} fill="currentColor" style={{ animationDelay: `${star.delay}ms` } as CSSProperties} />
      ))}
    </svg>
  );
}

/** A Hevalo+ gift's picture as the website ships it among the gifts' (shared `PLUS_GIFT_ART`), for where no server named it. */
export function plusGiftArtUrl(gift: PlusGiftId): string {
  return `/cosmetics/${giftArtKey(PLUS_GIFT_ART[gift])}`;
}

/**
 * The item: its picture when it has one, otherwise its kind's glyph. With `loop`, a gift that has a living round plays
 * it while it is on screen (GiftLoop.tsx); a grid of gifts asks it only of the one picked, so a page never moves many.
 * Hevalo+ given as a gift (`plus`) is drawn from its own picture where an older server names none.
 */
export function GiftItemArt({
  assetUrl,
  category,
  size = 96,
  className,
  loop = false,
  plus,
}: {
  assetUrl: string | null;
  category: string;
  size?: number;
  className?: string;
  loop?: boolean;
  plus?: PlusGiftId | null;
}): React.JSX.Element {
  const id = useSvgId('gplus');
  const drawn = useMemo(() => (!assetUrl && plus ? { __html: plusGiftSvg({ term: plus, size, idPrefix: id, title: '' }) } : null), [assetUrl, plus, size, id]);
  return (
    <span
      className={`gift-item-art gift-item-${category}${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {assetUrl ? (
        loop ? (
          <GiftLoopArt src={assetUrl} />
        ) : (
          <ItemPicture src={assetUrl} />
        )
      ) : drawn ? (
        <span className="gift-item-drawn" dangerouslySetInnerHTML={drawn} />
      ) : (
        <ItemGlyph category={category} size={Math.round(size * 0.45)} />
      )}
    </span>
  );
}

/**
 * A given gift's name with how many of it there are ("3 × Gul", "1 × Çay"), in the reader's language: a gift always
 * says its amount, so one is never mistaken for part of a bigger send.
 */
export function useGiftName(): (name: string, count: number) => string {
  const t = useT();
  const locale = useLocale();
  return useCallback((name: string, count: number) => t('gift.quantity.item', { count: Math.max(1, count).toLocaleString(locale), name }), [t, locale]);
}

/** The same as an element, the Kurmancî name marked as Kurmancî and the count round it left in the reader's language. */
export function GiftName({ name, count, as: Tag = 'span', className }: { name: string; count: number; as?: 'span' | 'b'; className?: string }): React.JSX.Element {
  const label = useGiftName()(name, count);
  const at = label.indexOf(name);
  if (at < 0) {
    return (
      <Tag className={className} lang="ku">
        {label}
      </Tag>
    );
  }
  return (
    <Tag className={className}>
      {label.slice(0, at)}
      <span lang="ku">{name}</span>
      {label.slice(at + name.length)}
    </Tag>
  );
}

/**
 * A gift's picture with a quiet "×3" at its corner when several of it were given, short as every count is ("×1.2K");
 * one gift's picture is left as it is. Decorative: the words beside it say how many.
 */
export function GiftCount({ count, children }: { count: number; children: ReactNode }): React.JSX.Element {
  const locale = useLocale();
  if (count <= 1) return <>{children}</>;
  return (
    <span className="gift-count">
      {children}
      <span className="gift-count-chip" aria-hidden="true">
        ×{compactCount(count, locale)}
      </span>
    </span>
  );
}
