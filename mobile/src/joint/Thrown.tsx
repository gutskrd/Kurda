import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Moving, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ROJ_REACTIONS, type JointPerson, type RojReaction } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import type { SheetAt } from '../draw/DrawSheet';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { PRINT_WHITE } from '../letters/PaperPrint';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { Icon } from '../theme/Icon';
import { MenuIn, PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { useSteady } from '../theme/useSteady';
import { radii, typography } from '../theme/tokens';
import { useThrown, type ThrownFace, type Together } from './together';

/**
 * A face thrown to everyone on the board: one of the six, picked from a row beside the pages. It rises from the thrower's
 * hand, or from the foot of the sheet when that is on another page, wearing who threw it, and is gone again.
 */

const FACE = 56;
const WHO = 24;
/** How far it rises, and for how long. */
const RISE = 150;
const RISE_MS = 1700;
/** The row closes by itself once nothing is picked for so long; one face follows another no sooner than this. */
const OPEN_MS = 5000;
const NEXT_MS = 500;

export function ThrownFaces({ here, people, page, at }: { here: Together; people: readonly JointPerson[]; page: string; at: SheetAt }): React.JSX.Element {
  const faces = useThrown(here);
  return (
    <View {...decorative()} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {faces.map((face) => (
        <Rising key={face.key} face={face} by={people.find((person) => person.id === face.by) ?? null} spot={spotOf(here, face, page, at)} onGone={here.landed} />
      ))}
    </View>
  );
}

/** Where on the stage it rises from. */
function spotOf(here: Together, { by, key }: ThrownFace, page: string, { scale, view, stage }: SheetAt): readonly [number, number] {
  const hand = here.hand(by);
  const at = hand?.page === page ? hand.at : null;
  const { zoom, x, y } = view.get();
  // At the foot they come up beside each other rather than one on another.
  const [left, top] = at ? [x + at[0] * scale * zoom, y + at[1] * scale * zoom] : [stage.width * (0.35 + 0.15 * (key % 3)), stage.height];
  const inside = (v: number, most: number): number => Math.max(FACE / 2, Math.min(most - FACE / 2, v));
  return [inside(left, stage.width), Math.max(Math.min(RISE + FACE, stage.height - FACE / 2), inside(top, stage.height))];
}

interface RisingProps {
  face: ThrownFace;
  /** Who threw it; null for this phone's own. */
  by: JointPerson | null;
  spot: readonly [number, number];
  onGone: (key: number) => void;
}

function Rising({ face, by, spot, onGone }: RisingProps): React.JSX.Element {
  const reduce = useReducedMotion();
  const up = useSharedValue(0);
  const size = useSharedValue(reduce ? 1 : 0.2);
  const seen = useSharedValue(1);
  // Where it began stays, whatever the hand does after.
  const [from] = useState(spot);
  const gone = useSteady(() => onGone(face.key));
  // A friend's is felt as it comes, one light tap.
  const theirs = by !== null;
  useEffect(() => {
    if (theirs) haptic('tap');
  }, [theirs]);
  useEffect(() => {
    if (!reduce) {
      size.set(withSequence(withSpring(1.15, { damping: 9, stiffness: 260 }), withTiming(1, { duration: 160 })));
      up.set(withTiming(1, { duration: RISE_MS, easing: Easing.out(Easing.quad) }));
    }
    seen.set(
      withDelay(
        RISE_MS - 450,
        withTiming(0, { duration: 450 }, (finished) => {
          'worklet';
          if (finished) scheduleOnRN(gone);
        }),
      ),
    );
  }, [reduce, size, up, seen, gone]);
  const looks = useAnimatedStyle(() => ({ opacity: seen.get(), transform: [{ translateY: -RISE * up.get() }, { scale: size.get() }] }));
  return (
    <Moving.View style={[styles.face, { left: from[0] - FACE / 2, top: from[1] - FACE / 2 }, looks]} testID="joint-thrown">
      <View style={styles.large}>
        <Text style={styles.glyph} allowFontScaling={false}>
          {face.face}
        </Text>
      </View>
      {by ? (
        <View style={styles.who}>
          <Avatar name={shownName(by)} size={WHO} photoUrl={by.avatarUrl} />
        </View>
      ) : null}
    </Moving.View>
  );
}

/** The six faces in the place of the pages, for as long as they are picked from. */
export function FaceThrower({ onFace, onClose }: { onFace: (face: RojReaction) => void; onClose: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const last = useRef(0);
  const [thrown, setThrown] = useState(0);
  const close = useSteady(onClose);
  useEffect(() => {
    const timer = setTimeout(close, OPEN_MS);
    return () => clearTimeout(timer);
  }, [thrown, close]);
  return (
    <MenuIn style={[styles.row, { flexDirection: dir.row }]} testID="joint-face-row">
      {ROJ_REACTIONS.map((face, i) => (
        <PressableScale
          key={face}
          onPress={() => {
            const now = Date.now();
            if (now - last.current < NEXT_MS) return;
            last.current = now;
            setThrown(now);
            haptic('tap');
            onFace(face);
          }}
          accessibilityRole="button"
          accessibilityLabel={t('chat.reactions.with', { emoji: face })}
          style={styles.one}
          testID={`joint-face-${i}`}
        >
          <Text style={styles.glyph} allowFontScaling={false}>
            {face}
          </Text>
        </PressableScale>
      ))}
      <PressableScale onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.one} testID="joint-faces-close">
        <Icon name="close" size={22} color={colors.textPrimary} />
      </PressableScale>
    </MenuIn>
  );
}

const styles = StyleSheet.create({
  face: { position: 'absolute', width: FACE, height: FACE, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: typography.sizes.title, lineHeight: 38, includeFontPadding: false, textAlign: 'center' },
  large: { transform: [{ scale: 1.6 }] },
  who: { position: 'absolute', right: -10, bottom: -8, padding: 2, borderRadius: radii.pill, backgroundColor: PRINT_WHITE },
  row: { flex: 1, alignItems: 'center' },
  one: { flex: 1, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
