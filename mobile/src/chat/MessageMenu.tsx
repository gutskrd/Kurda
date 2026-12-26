import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';
import { MESSAGE_MARKS, type MessageMark } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { FaceButton, useSway } from '../roj/FaceRow';
import { useKeptFaces } from '../roj/useAnswering';
import { useSender } from '../roj/sending';
import { ScrollView } from '../theme/Scroll';
import { springTo } from '../theme/animate';
import { HeldMenu, type HeldRect } from '../theme/HeldMenu';
import { showNotice } from '../theme/notice';
import { ReachGroup } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing } from '../theme/tokens';
import type { MessageAction, MessageOptions } from './messageOptions';

/** The bar's height, the room at its two ends, and the least and most room one reaction takes in it. */
const BAR = 58;
const END = 6;
const LEAST = 44;
const MOST = 52;
/** The air between two rounds, and the largest round. */
const AIR = 8;
const ROUND = 42;
/** How far behind the one before it each pops in. */
const STAGGER_MS = 20;

/** The bar on a screen this wide: all of them side by side, or as many as fit and half of the next, which says there are more. */
export function reactionBar(screen: number): { width: number; height: number; pitch: number } {
  const room = screen - 2 * spacing.sm - 2 * END;
  const all = room / MESSAGE_MARKS.length;
  if (all >= LEAST) {
    const pitch = Math.min(MOST, all);
    return { width: pitch * MESSAGE_MARKS.length + 2 * END, height: BAR, pitch };
  }
  const half = room + END;
  return { width: room + 2 * END, height: BAR, pitch: half / (Math.floor(half / LEAST - 0.5) + 0.5) };
}

/** How far the bar starts scrolled: at its beginning, which is the right end where reading goes right to left, or as far as shows the reader's own reaction whole. */
export function barStart(mine: MessageMark | null, bar: { width: number; pitch: number }, rtl: boolean): number {
  const last = MESSAGE_MARKS.length * bar.pitch + 2 * END - bar.width;
  const start = rtl ? last : 0;
  if (!mine) return Math.max(0, start);
  const at = MESSAGE_MARKS.indexOf(mine);
  const left = END + (rtl ? MESSAGE_MARKS.length - 1 - at : at) * bar.pitch;
  const seen = Math.min(Math.max(start, left + 1.5 * bar.pitch - bar.width), left - bar.pitch / 2);
  return Math.max(0, Math.min(last, seen));
}

/**
 * A held chat message's menu, as messaging apps draw it (theme/HeldMenu.tsx): the reactions sit over the message in a bar,
 * the reader's own faces among them, and its actions (Reply, Copy, Unsend, Report) under it. The reader's own reaction is
 * drawn as chosen, and choosing it again takes it off. Holding a face lets it be deleted, as on a day or a post.
 */
export function MessageMenu({
  anchor,
  side,
  preview,
  react,
  actions,
  onClose,
}: {
  anchor: HeldRect;
  side: 'left' | 'right';
  /** The message as the thread draws it. */
  preview: ReactNode;
  react?: MessageOptions['react'];
  actions: readonly MessageAction[];
  onClose: () => void;
}): React.JSX.Element {
  const size = reactionBar(useWindowDimensions().width);
  return (
    <HeldMenu
      anchor={anchor}
      side={side}
      preview={preview}
      bar={react ? { width: size.width, height: size.height, draw: (close) => <Reactions react={react} bar={size} onDone={close} /> } : undefined}
      actions={actions}
      testID="message"
      onClose={onClose}
    />
  );
}

function Reactions({ react, bar, onDone }: { react: NonNullable<MessageOptions['react']>; bar: { width: number; pitch: number }; onDone: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const { faces, row, setRow, forget } = useKeptFaces({ sender: useSender(), once: true, say: showNotice, onDeleted: (_sender, mark) => react.onFaceGone(mark) });
  const changing = row === 'change';
  const lean = useSway(changing, dir.rtl);
  const pops = useRef(MESSAGE_MARKS.map(() => new Animated.Value(reduce ? 1 : 0))).current;
  const arrive = useEffectEvent(() => {
    if (reduce) return;
    const run = Animated.stagger(STAGGER_MS, pops.map((v) => springTo(v, 1, 'release')));
    run.start();
    return () => run.stop();
  });
  // Once, as the menu opens.
  useEffect(() => arrive(), []);
  // Put at its start until a finger moves it.
  const scroller = useRef<ScrollView>(null);
  const moved = useRef(false);
  const pick = (mark: MessageMark): void => {
    react.onPick(mark);
    onDone();
  };
  const size = { width: bar.pitch, height: BAR, round: Math.min(ROUND, Math.round(bar.pitch - AIR)) };
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      style={styles.bar}
      contentContainerStyle={[styles.row, { flexDirection: dir.row }]}
      onScrollBeginDrag={() => {
        moved.current = true;
      }}
      onContentSizeChange={() => {
        if (!moved.current) scroller.current?.scrollTo({ x: barStart(react.mine, bar, dir.rtl), animated: false });
      }}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('chat.reactions.label')}
      testID="message-reactions"
    >
      <ReachGroup gap={0}>
        {MESSAGE_MARKS.map((mark, i) => (
          <Animated.View key={mark} style={{ opacity: pops[i], transform: [{ scale: pops[i]!.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
            <FaceButton
              mark={mark}
              chosen={react.mine === mark}
              mineFace={react.mineFace}
              faces={faces}
              changing={changing}
              lean={lean}
              size={size}
              ink={colors.textPrimary}
              onPick={pick}
              onRow={setRow}
              onDelete={forget}
              testID={`react-${mark}`}
            />
          </Animated.View>
        ))}
      </ReachGroup>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flex: 1, borderRadius: radii.pill },
  row: { paddingHorizontal: END, alignItems: 'center' },
});
