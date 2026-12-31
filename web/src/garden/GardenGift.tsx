import { GIFT_FLOWERS, grownPictureOf, type GiftFlower } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { ChevronIcon, GiftIcon } from '../components/icons';
import { pictureUrl } from './GardenScene';
import { kindAbout, kindNamed } from './names';

/**
 * The gift flower the first lesson brings: three flowers of the Kurdish spring to choose from, each with its name, what
 * it is and a line about it. Choosing one plants it, free, and the card is gone.
 */
export function GardenGift({ busy, onChoose }: { busy: GiftFlower | null; onChoose: (kind: GiftFlower) => void }): React.JSX.Element {
  const t = useT();
  return (
    <section className="garden-gift" aria-labelledby="garden-gift-title">
      <div className="garden-gift-head">
        <span className="garden-gift-mark" aria-hidden="true">
          <GiftIcon size={20} />
        </span>
        <div>
          <h2 id="garden-gift-title" className="garden-gift-title">
            {t('garden.gift.title')}
          </h2>
          <p className="garden-gift-sub">{t('garden.gift.sub')}</p>
        </div>
      </div>
      <ul className="garden-gift-choices">
        {GIFT_FLOWERS.map((kind) => {
          const named = kindNamed(t, kind);
          return (
            <li key={kind}>
              <button
                type="button"
                className={`garden-gift-choice${busy === kind ? ' is-busy' : ''}`}
                disabled={busy !== null}
                aria-busy={busy === kind || undefined}
                aria-label={t('garden.gift.choose', { name: named.meaning ? `${named.name} (${named.meaning})` : named.name })}
                onClick={() => onChoose(kind)}
              >
                <img className="garden-gift-picture" src={pictureUrl(grownPictureOf(kind))} alt="" draggable={false} />
                <span className="garden-gift-words">
                  <span className="garden-gift-name">
                    {named.name}
                    {named.meaning && <span className="garden-gift-meaning"> · {named.meaning}</span>}
                  </span>
                  <span className="garden-gift-about">{kindAbout(t, kind)}</span>
                </span>
                <ChevronIcon size={18} className="garden-gift-go flip-rtl" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
