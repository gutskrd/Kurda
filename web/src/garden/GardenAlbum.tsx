import { GARDEN_VISITORS, VISITOR_BEAUTY, visitorAlbumPictureOf, visitorsMet } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { isPainted, pictureUrl } from './GardenScene';
import { visitorNamed } from './names';

/**
 * The visitors' album: the garden's beauty, and every animal in the order they come. One already met shows its picture
 * and its name; one still to come shows only its dark outline and the beauty it waits for.
 */
export function GardenAlbum({ beauty, number }: { beauty: number; number: (n: number) => string }): React.JSX.Element {
  const t = useT();
  const met = new Set(visitorsMet(beauty));
  return (
    <div className="garden-sheet garden-album">
      <h2 className="garden-sheet-title">{t('garden.album.title')}</h2>
      <p className="garden-sheet-sub">{t('garden.album.sub')}</p>
      <p className="garden-album-beauty">{t('garden.album.beauty', { count: number(beauty) })}</p>
      <ul className="garden-album-list">
        {GARDEN_VISITORS.map((kind) => {
          const known = met.has(kind);
          const named = visitorNamed(t, kind);
          const picture = visitorAlbumPictureOf(kind);
          return (
            <li key={kind} className={`garden-album-item${known ? '' : ' is-unmet'}`}>
              {isPainted(picture) ? (
                <img className="garden-album-picture" src={pictureUrl(picture)} alt="" loading="lazy" />
              ) : (
                <span className="garden-album-picture is-blank" aria-hidden="true" />
              )}
              {known ? (
                <span className="garden-album-words">
                  <span className="garden-album-name">{named.name}</span>
                  {named.meaning && <span className="garden-album-meaning">{named.meaning}</span>}
                </span>
              ) : (
                <span className="garden-album-words">
                  <span className="garden-album-name">{t('garden.album.unmet')}</span>
                  <span className="garden-album-meaning">{t('garden.album.waits', { count: number(VISITOR_BEAUTY[kind]) })}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
