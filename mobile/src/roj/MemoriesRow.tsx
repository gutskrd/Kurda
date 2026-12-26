import { useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { ROJ_MEMORIES_MAX, type RojMemory } from '@kurda/shared';
import { reachRoom } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { useAccountHeld } from '../reports/HeldNotice';
import { FadeEdges } from '../theme/FadeEdges';
import { HeldMenu, type HeldRect } from '../theme/HeldMenu';
import { ScrollView } from '../theme/Scroll';
import { showNotice } from '../theme/notice';
import { layout, spacing } from '../theme/tokens';
import { MemoryDelete, MemoryRename } from './MemoryChanges';
import { MemoryRound, RoundButton } from './MemoryRound';
import { removeMemory, useMemories } from './memories';
import { useRojOpen } from './store';

/**
 * The memories on a profile, side by side under the head: a tap plays one. On your own the first circle is empty and
 * makes a new one, and one held down can have its days or its name changed, or be deleted. With nothing to show there is
 * no row, and none while the days themselves are closed to the reader.
 */

const ROUND = 76;

export function MemoriesRow({ userId, name, own = false }: { userId: string; /** Whose memories they are. */ name: string; own?: boolean }): React.JSX.Element | null {
  const { client } = useAuth();
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const locked = useAccountHeld();
  const open = useRojOpen();
  const { width } = useWindowDimensions();
  const { memories, again, show } = useMemories(open ? userId : null);
  const [held, setHeld] = useState<{ memory: RojMemory; rect: HeldRect } | null>(null);
  const [changing, setChanging] = useState<{ memory: RojMemory; how: 'name' | 'delete' | null } | null>(null);
  const scroller = useRef<ScrollView>(null);
  const dragged = useRef(false);
  const mirrored = dir.row === 'row-reverse';
  const shown = memories ?? [];
  const mine = own && !locked;
  const more = mine && shown.length < ROJ_MEMORIES_MAX;
  if (!open || (shown.length === 0 && !more)) return null;

  const settled = (): void => setChanging((was) => was && { ...was, how: null });
  // Gone from the row at once, and back with the reason when it could not be deleted.
  const remove = async (memory: RojMemory): Promise<void> => {
    show(shown.filter((m) => m.id !== memory.id));
    const res = await removeMemory(client, memory.id);
    if (res.ok) return;
    showNotice(describeError(res.error, t));
    again();
  };

  return (
    <>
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
          {more ? <RoundButton label={t('memories.new')} name={t('memories.newShort')} cover="new" size={ROUND} onPress={() => navigation.navigate('MemoryMake')} testID="memories-new" /> : null}
          {shown.map((m) => (
            <RoundButton
              key={m.id}
              label={m.title}
              cover={m.cover}
              owner={name}
              size={ROUND}
              onPress={() => navigation.navigate('Roj', { memoryId: m.id })}
              onHold={mine ? (rect) => setHeld({ memory: m, rect }) : undefined}
              testID={`memories-${m.id}`}
            />
          ))}
        </ScrollView>
      </FadeEdges>
      {held ? (
        <HeldMenu
          anchor={held.rect}
          side={held.rect.x + held.rect.width / 2 < width / 2 ? 'left' : 'right'}
          preview={<MemoryRound cover={held.memory.cover} size={ROUND} owner={name} />}
          actions={[
            { key: 'days', label: t('memories.days'), icon: 'plus', onPress: () => navigation.navigate('MemoryMake', { memoryId: held.memory.id }) },
            { key: 'name', label: t('memories.rename'), icon: 'pencil', onPress: () => setChanging({ memory: held.memory, how: 'name' }) },
            { key: 'delete', label: t('memories.delete'), icon: 'trash', destructive: true, onPress: () => setChanging({ memory: held.memory, how: 'delete' }) },
          ]}
          testID="memory"
          onClose={() => setHeld(null)}
        />
      ) : null}
      {changing ? (
        <>
          <MemoryRename
            memory={changing.memory}
            up={changing.how === 'name'}
            onClose={settled}
            onRenamed={(title) => show(shown.map((m) => (m.id === changing.memory.id ? { ...m, title } : m)))}
          />
          <MemoryDelete memory={changing.memory} up={changing.how === 'delete'} onClose={settled} onDelete={() => void remove(changing.memory)} />
        </>
      ) : null}
    </>
  );
}

/** The circles are pressed past their edge above and below, up to what stands round the row. */
const ROOM = reachRoom(spacing.sm);

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -layout.gutter, paddingVertical: spacing.sm },
  // Grows to the screen's width, so a short row right to left still starts at the right.
  row: { flexGrow: 1, gap: spacing.sm, paddingHorizontal: layout.gutter - spacing.xs },
});
