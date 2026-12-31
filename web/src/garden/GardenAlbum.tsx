import { VISITOR_TURN, visitorAlbumPictureOf, type GardenVisitorKey } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { isPainted, pictureUrl } from './GardenScene';
import { visitorNamed } from './names';

/**
 * The visitors' album: every animal in the turn they wait in. One already met shows its picture and its name; one still
 * to come shows only its dark outline.
 */
export function GardenAlbum({ came }: { came: readonly GardenVisitorKey[] }): React.JSX.Element {
  const t = useT();
  return (
    <div className="garden-sheet garden-album">
      <h2 className="garden-sheet-title">{t('garden.album.title')}</h2>
      <p className="garden-sheet-sub">{t('garden.album.sub')}</p>
      <ul className="garden-album-list">
        {VISITOR_TURN.map((kind) => {
          const known = came.includes(kind);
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
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
