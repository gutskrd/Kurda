import { ROJ_NOW, type MessageReacted, type RojPerson } from '@kurda/shared';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { ScrollView } from '../theme/Scroll';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing } from '../theme/tokens';
import { FaceRound } from './FaceRound';
import { RojActionRow, type RojAction } from './RojSheets';

/** Somebody who reacted, or only looked: to a day, a post or a message. */
export interface Reactor {
  user: RojPerson;
  /** When, where that is told. */
  seenAt?: string;
  reacted: MessageReacted | null;
}

/** Everyone who answered one Roj, in the order they are shown, and which of them is being looked at. */
export interface FacesOpen {
  itemId: string;
  people: readonly Reactor[];
  at: number;
}

export const personName = (p: Reactor): string => p.user.displayName || p.user.username;

/** What a reaction is called aloud: whose it is, and the emoji it stands for. */
export function reactionLabel(p: Reactor, t: ReturnType<typeof useI18n>['t']): string {
  const from = t('roj.face.from', { name: personName(p) });
  return p.reacted && p.reacted.reaction !== ROJ_NOW ? `${from} ${p.reacted.reaction}` : from;
}

/**
 * The faces a day was answered with, large, one at a time: swipe to the next, or tap one of the small ones beneath.
 * What can be done with a face is about the one in the middle. An answer of one's own is shown in it alone.
 */
export function RojFacesSheet({
  open,
  title,
  onAt,
  actions,
  onClose,
}: {
  open: FacesOpen | null;
  /** What it is called, where that is not whose face it is. */
  title?: string;
  onAt?: (at: number) => void;
  actions: readonly RojAction[];
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const pages = useRef<ScrollView>(null);
  /** The page a tap is on its way to: the ones it passes are not stops. */
  const aim = useRef<number | null>(null);
  const people = open?.people ?? [];
  const at = open?.at ?? 0;
  const count = people.length;
  const pageOf = (i: number): number => (dir.rtl ? count - 1 - i : i);
  const inOrder = dir.rtl ? [...people].reverse() : people;
  const current = people[at];

  const place = pageOf(at) * width;
  const first = useRef(true);
  useEffect(() => {
    if (!width) return;
    pages.current?.scrollTo({ x: place, animated: !first.current && !still });
    first.current = false;
  }, [place, width, still]);
  useEffect(() => {
    if (!open) first.current = true;
  }, [open]);

  return (
    <BottomSheet visible={open !== null} onClose={onClose} title={title ?? (current ? t('roj.face.from', { name: personName(current) }) : '')} contentStyle={styles.flush} testID="roj-faces">
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <ScrollView
          ref={pages}
          horizontal
          pagingEnabled
          style={ROOM.scroller}
          contentContainerStyle={ROOM.content}
          scrollEnabled={count > 1}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          contentOffset={{ x: place, y: 0 }}
          onScrollBeginDrag={() => {
            aim.current = null;
          }}
          onScroll={(e) => {
            if (!width) return;
            const now = pageOf(Math.round(e.nativeEvent.contentOffset.x / width));
            if (aim.current !== null) {
              if (now === aim.current) aim.current = null;
              return;
            }
            if (now !== at && now >= 0 && now < count) onAt?.(now);
          }}
          testID="roj-faces-pages"
        >
          {inOrder.map((p) => (
            <View key={p.user.id} style={[styles.page, { width }]}>
              <View accessible accessibilityRole="image" accessibilityLabel={reactionLabel(p, t)}>
                {p.reacted ? <FaceRound mark={p.reacted.reaction} face={p.reacted.face} size={LARGE} ground="none" /> : null}
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
      {count > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, ROOM.content]} style={[styles.strip, ROOM.scroller]}>
          {inOrder.map((p) => {
            const i = people.indexOf(p);
            return (
              <Pressable
                key={p.user.id}
                onPress={() => {
                  if (i === at) return;
                  aim.current = i;
                  onAt?.(i);
                }}
                reach="none"
                accessibilityRole="button"
                accessibilityState={{ selected: i === at }}
                accessibilityLabel={reactionLabel(p, t)}
                testID={`roj-faces-${i}`}
                style={({ pressed }) => [styles.small, { borderColor: i === at ? colors.accent : 'transparent' }, pressed && { opacity: pressedDim }]}
              >
                {p.reacted ? <FaceRound mark={p.reacted.reaction} face={p.reacted.face} size={SMALL} ground="none" /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <View style={styles.actions}>
        {actions.map((a) => (
          <RojActionRow key={a.key} action={a} />
        ))}
      </View>
    </BottomSheet>
  );
}

/** A friend's face as large as a sheet has room for. */
const LARGE = 260;
const SMALL = 52;

/** The faces are larger than any reach, so nothing of theirs is cut off. */
const ROOM = reachRoom(0);

const styles = StyleSheet.create({
  flush: { paddingHorizontal: 0 },
  page: { alignItems: 'center', paddingVertical: spacing.ms },
  strip: { flexGrow: 0, marginBottom: spacing.ms },
  row: { flexGrow: 1, justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  small: { padding: spacing.xs, borderWidth: 3, borderRadius: radii.pill },
  actions: { paddingHorizontal: spacing.md },
});
