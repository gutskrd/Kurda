import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BookBack, BookChapter } from '@kurda/shared';
import { useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { HeaderButton } from '../navigation/HeaderButton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { Loading } from '../theme/Loading';
import { TileButton } from '../theme/Tile';
import { showSnack } from '../theme/snack';
import { spacing } from '../theme/tokens';
import { formatNumber } from '../i18n/format';
import { useSteady } from '../theme/useSteady';
import { BookEnd } from './BookEnd';
import { BookReader } from './BookReader';
import { BookPaper } from './paper';
import { useHeightsOnPhone } from './measured';
import { backPieces, chapterPieces, Opening } from './pieces';
import { keepPlace, placeIn } from './place';
import { useBookContents } from './book';

/** One chapter of the book, or what stands behind them all, on pages that turn. */
export function BookChapterScreen({ chapter, onExit }: { chapter: number | 'back'; onExit: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { client, user } = useAuth();
  const { t, locale } = useI18n();
  const { contents } = useBookContents();
  const [page, setPage] = useKept<BookChapter | BookBack | null>(`book:${chapter}`, null);
  const [error, setError] = useState<ApiError | null>(null);
  const load = useCallback(() => {
    setError(null);
    void client.get<BookChapter | BookBack>(`/books/road/${chapter}`).then((res) => {
      if (res.ok) setPage((was) => (JSON.stringify(was) === JSON.stringify(res.data) ? was : res.data));
      else setError(res.error);
    });
  }, [client, chapter, setPage]);
  useEffect(load, [load]);
  // The book is not open to them, or no longer: its first page says how it is opened.
  const shut = error?.code === 'BOOK_PLUS';
  useEffect(() => {
    if (shut) navigation.replace('Book');
  }, [shut, navigation]);

  // Read while the chapter is on its way, so that its pages stand as it comes.
  useHeightsOnPhone();
  // Where they stopped, when it was in this chapter.
  const userId = user?.id;
  const [from, setFrom] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void (userId ? placeIn(userId) : Promise.resolve(null)).then((place) => live && setFrom(place?.chapter === chapter ? place.piece : null));
    return () => {
      live = false;
    };
  }, [userId, chapter]);
  const note = (piece: string): void => {
    if (userId && chapter !== 'back') keepPlace(userId, { chapter, piece });
  };

  // The meanings, covered to try oneself.
  const [covered, setCovered] = useState(0);
  const times = useRef(0);
  const cover = (): void => {
    if (covered > 0) return setCovered(0);
    times.current += 1;
    setCovered(times.current);
    showSnack({ icon: 'eye-off', text: t('book.meanings.hidden') });
  };

  const next = contents?.chapters.find((c) => c.number === Number(chapter) + 1)?.number ?? null;
  const goOn = useSteady(() => navigation.replace('BookChapter', { chapter: next ?? 'back' }));
  const tale = useSteady((slug: string) => navigation.navigate('StoryReader', { slug }));
  const onward = next === null ? t('book.back') : t('coursemap.path.unit', { n: formatNumber(next, locale) });
  const { height, fontScale } = useWindowDimensions();
  const letters = Math.round((240 * Math.min(1, height / 800)) / fontScale);
  const pieces = useMemo(() => {
    if (!page) return null;
    if ('months' in page) return backPieces(page, t, <BookEnd />);
    const end = (
      <View style={styles.end}>
        {next === null ? null : <Opening chapter={next} />}
        <TileButton label={onward} onPress={goOn} testID="book-onward" />
      </View>
    );
    return chapterPieces(page, { t, letters, onTale: tale, end });
  }, [page, t, letters, tale, goOn, onward, next]);
  const title = chapter === 'back' ? t('book.title') : t('coursemap.path.unit', { n: formatNumber(chapter, locale) });

  return (
    <BookPaper>
      <ScreenHeader
        title={title}
        onBack={onExit}
        right={<HeaderButton icon={covered > 0 ? 'eye-off' : 'eye'} label={t(covered > 0 ? 'book.meanings.show' : 'book.meanings.hide')} onPress={cover} testID="book-meanings" />}
      />
      <AsyncBoundary loading={!pieces && !error} error={pieces || shut ? null : error} onRetry={load} skeleton={<Loading />}>
        {() =>
          page && pieces && from !== undefined ? (
            <BookReader key={String(chapter)} pieces={pieces} content={page} as={`${locale}:${letters}:${next}`} from={from} covered={covered} onPlace={note} />
          ) : (
            <Loading />
          )
        }
      </AsyncBoundary>
    </BookPaper>
  );
}

const styles = StyleSheet.create({ end: { paddingTop: spacing.lg, paddingBottom: spacing.md } });
