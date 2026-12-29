import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { UNDER } from '../feed/community/layout';
import { PostGrid, useCardGrid } from '../feed/community/PostGrid';
import { useScreenSize } from '../feed/page/screenSize';
import type { HomePagesState } from '../feed/page/useHomePages';
import { useI18n } from '../i18n/I18nContext';
import { layout, spacing } from '../theme/tokens';

/**
 * What a search found among the posts, as the cards of the Community grid: a few among everything else that was found, or
 * all of them on a page's own list. The pages opened from either go on through all.
 */

/** Two rows of two: enough to see whether they are what was meant. */
const FEW = 4;

export function FoundCards({ read, width, onOpened }: { read: HomePagesState; width: number; onOpened: () => void }): React.JSX.Element {
  const { blocks, row, menu } = useCardGrid({ name: 'found', read, width, most: FEW, onOpened });
  return (
    <>
      <View style={styles.few} testID="found-cards">{blocks.map(row)}</View>
      {menu}
    </>
  );
}

export function FoundGrid({
  read,
  foot,
  head,
  empty,
  onOpened,
}: {
  read: HomePagesState;
  /** The room under the last cards. */
  foot: number;
  head: ReactNode;
  empty: ReactNode;
  /** A post is being opened, so the search led somewhere. */
  onOpened: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const [size, measure] = useScreenSize();
  const room = useMemo(() => ({ top: spacing.md, bottom: foot }), [foot]);
  return (
    <View style={styles.page} onLayout={measure} testID="found-posts">
      {size ? (
        <PostGrid name="found" read={read} size={size} room={room} head={head} empty={<View style={styles.empty}>{empty}</View>} endLabel={t('feed.caughtUp.title')} onOpened={onOpened} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // The next section keeps the distance it has to any other.
  few: { marginBottom: -UNDER },
  page: { flex: 1 },
  empty: { paddingTop: spacing.xxl, paddingHorizontal: layout.gutter },
});
