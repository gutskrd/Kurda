import { pageDecor, stickersOnPictures, type LetterDecor, type WrittenPage } from '@kurda/shared';
import { PostPictures, type SlideImage } from '../composer/PostPictures';
import { useT } from '../i18n/I18nProvider';
import { PostOnPaper, madeWhole } from './PostPaper';

/**
 * A post whose pages are of several kinds (shared `mixedPages`), one under another on its own page: a sheet for each that
 * is written, a picture over its caption, and the poll under its question.
 */
export function MixedPages({
  pages,
  decor,
  pictures,
  makers,
  poll,
}: {
  pages: readonly WrittenPage[];
  decor: LetterDecor;
  pictures: readonly SlideImage[];
  makers?: readonly unknown[];
  poll: React.ReactNode;
}): React.JSX.Element {
  const t = useT();
  const stickers = stickersOnPictures(decor);
  return (
    <ol className="post-pages">
      {pages.map(({ words, on }, i) => {
        const picture = on.picture === undefined ? undefined : pictures[on.picture];
        return (
          <li key={i} aria-label={pages.length > 1 ? t('post.pageOf', { n: i + 1, total: pages.length }) : undefined}>
            {picture && <PostPictures className="post-pictures" images={[picture]} stickers={new Map([[0, stickers.filter((s) => s.on === on.picture)]])} />}
            {picture || on.poll ? (
              <p className="post-body" dir="auto">
                {words}
              </p>
            ) : (
              <PostOnPaper body={words} decor={pageDecor(decor, i)} whole={madeWhole({ makers }, on)} pictures={pictures} />
            )}
            {on.poll && poll}
          </li>
        );
      })}
    </ol>
  );
}
