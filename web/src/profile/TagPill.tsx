import { PLUS_TAG_SKU, shopItemDescription, type ProfileWordTag } from '@kurda/shared';
import { MembersIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';
import './tagPill.css';

/**
 * A word tag worn by the name (shared shop-tags.ts): its Kurmancî word in an ink pill with a small kilim diamond, as
 * written in every language, and what it means in the reader's language on hover and to a screen reader. The members'
 * Hevalo+ tag is the one tag in gold, with a crown for the diamond, since only a member wears it.
 */
export function TagPill({
  tag,
  className,
}: {
  tag: Pick<ProfileWordTag, 'label' | 'meaning'> & { sku?: string };
  className?: string;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const meaning = shopItemDescription({ name: tag.label, description: tag.meaning }, locale);
  const plus = tag.sku === PLUS_TAG_SKU;
  return (
    <span
      className={`tag-pill${plus ? ' is-plus' : ''}${className ? ` ${className}` : ''}`}
      title={meaning ? t('tag.withMeaning', { word: tag.label, meaning }) : tag.label}
    >
      {plus ? <MembersIcon size={14} className="tag-pill-crown" /> : <span className="tag-pill-mark" aria-hidden="true" />}
      {/* Isolated, so a right-to-left page keeps the Latin word and the + of Hevalo+ in their own order. */}
      <bdi className="tag-pill-word" lang={plus ? undefined : 'ku'}>
        {tag.label}
      </bdi>
      {meaning && <span className="sr-only">{`, ${meaning}`}</span>}
    </span>
  );
}
