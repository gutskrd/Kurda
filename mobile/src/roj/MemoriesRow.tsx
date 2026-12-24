import { useRef } from 'react';
import { useNavigation } from '@react-navigation/native';
import { ScrollView, StyleSheet } from 'react-native';
import { ROJ_MEMORIES_MAX } from '@kurda/shared';
import { reachRoom } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { useAccountHeld } from '../reports/HeldNotice';
import { FadeEdges } from '../theme/FadeEdges';
import { layout, spacing } from '../theme/tokens';
import { ArchButton } from './MemoryArch';
import { useMemories } from './memories';
import { useRojOpen } from './store';

/**
 * The memories on a profile, side by side under the head: a tap plays one. On your own the first window is empty and
 * makes a new one. With nothing to show there is no row, and none while the days themselves are closed to the reader.
 */

const ARCH = 76;

export function MemoriesRow({ userId, name, own = false }: { userId: string; /** Whose memories they are. */ name: string; own?: boolean }): React.JSX.Element | null {
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const held = useAccountHeld();
  const open = useRojOpen();
  const { memories } = useMemories(open ? userId : null);
  const scroller = useRef<ScrollView>(null);
  const dragged = useRef(false);
  const mirrored = dir.row === 'row-reverse';
  const shown = memories ?? [];
  const more = own && !held && shown.length < ROJ_MEMORIES_MAX;
  if (!open || (shown.length === 0 && !more)) return null;

  return (
    <FadeEdges style={styles.bleed}>
      <ScrollView
        ref={scroller}
        onContentSizeChange={() => {
          if (mirrored && !dragged.current) scroller.current?.scrollToEnd({ animated: false });
        }}
        onScrollBeginDrag={() => {
          dragged.current = true;
        }}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={ROOM.scroller}
        contentContainerStyle={[styles.row, ROOM.content, { flexDirection: dir.row }]}
        accessibilityLabel={t('memories.title')}
        testID="memories-row"
      >
        {more ? <ArchButton label={t('memories.new')} name={t('memories.newShort')} cover="new" width={ARCH} onPress={() => navigation.navigate('MemoryMake')} testID="memories-new" /> : null}
        {shown.map((m) => (
          <ArchButton key={m.id} label={m.title} cover={m.cover} owner={name} width={ARCH} onPress={() => navigation.navigate('Roj', { memoryId: m.id })} testID={`memories-${m.id}`} />
        ))}
      </ScrollView>
    </FadeEdges>
  );
}

/** The windows are pressed past their edge above and below, up to what stands round the row. */
const ROOM = reachRoom(spacing.sm);

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -layout.gutter, paddingVertical: spacing.sm },
  // Grows to the screen's width, so a short row right to left still starts at the right.
  row: { flexGrow: 1, gap: spacing.sm, paddingHorizontal: layout.gutter },
});
