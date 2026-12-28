import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { POTION_GEWHER, type Hearts } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { PotionResult } from '../lesson/transport';
import { useValley } from '../lesson/ValleyScope';
import { CARD } from '../lesson/valley';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { CROSSFADE_MS, DRINK_MS, FILL_MS, FILL_STAGGER_MS, HeartRow, PotionFlask } from './art';

/** The hearts over the sheet, and the potion on its card. */
const SHEET_HEART = 44;
const CARD_POTION = 88;
/** The Drink button is as tall as the sheet's main buttons; Leave lesson is a little lower, as the quiet way out. */
const DRINK_HEIGHT = 50;
const LEAVE_HEIGHT = 48;
/** How long the hearts stay full on the sheet before it closes and the lesson goes on. */
const HOLD_MS = 250;

/**
 * Out of hearts: a sheet over the lesson, never a dead end. It says first what the learner did (how many they got
 * right, and that every miss taught them something), then offers the potion, which fills every heart and carries on
 * from here, and "Try again", which is always free. With no potion, or none to drink offline, "Try again" leads, and
 * with none left one can be bought for gems.
 * "Leave lesson" keeps the session, and coming back shows this again.
 *
 * Drinking sends one request however often the card is tapped. When it is drunk the flask tips back and empties while
 * the hearts fill one after another, each with a light tap and the potion's chime once; then `onRefilled` brings the
 * next exercise. If the potion did not work, the sheet says so quietly and the card can be tapped again.
 */
export function OutOfHearts({
  visible,
  hearts,
  potions,
  right,
  drink,
  buy,
  onRefilled,
  startAgain,
  onLeave,
}: {
  visible: boolean;
  /** The lesson's hearts, none of them left. */
  hearts: Hearts;
  /** How many potions the learner holds, or null while not known. */
  potions: number | null;
  /** Exercises this session answered right the first time. */
  right: number;
  /** Drinks a potion; absent where none can be drunk, as offline. Null when it did not work. */
  drink?: () => Promise<PotionResult | null>;
  /** Buys a potion for gems when none is left; absent offline. Says what went wrong, or null once it is held. */
  buy?: () => Promise<string | null>;
  /** The hearts once the potion has been seen to fill them. */
  onRefilled: (hearts: Hearts) => void;
  /** Starts the lesson again; says what went wrong, or null once it has. */
  startAgain: () => Promise<string | null>;
  onLeave: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const valley = useValley();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const [pending, setPending] = useState<'potion' | 'again' | 'buy' | null>(null);
  const [drunk, setDrunk] = useState<Hearts | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // One thing at a time: a second tap while a potion or a fresh start is on its way sends nothing.
  const busy = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    if (!visible) return;
    busy.current = false;
    setPending(null);
    setDrunk(null);
    setProblem(null);
  }, [visible]);
  useEffect(
    () => () => {
      for (const id of timers.current) clearTimeout(id);
    },
    [],
  );

  const offline = !drink;
  const none = potions === 0;
  const canDrink = !offline && !none;

  const drinkOne = async (): Promise<void> => {
    if (busy.current || !drink) return;
    busy.current = true;
    setPending('potion');
    setProblem(null);
    const result = await drink();
    setPending(null);
    if (!result || result.hearts.left <= hearts.left) {
      busy.current = false;
      setProblem(t('hearts.out.failed'));
      return;
    }
    setDrunk(result.hearts);
    playSound('potion');
    const filled = result.hearts.left - hearts.left;
    const later = (ms: number, run: () => void) => timers.current.push(setTimeout(run, ms));
    // A light tap as each heart lands, one after another as they fill (crossfading under Reduce Motion), and the right
    // answer's feel once they are all full.
    const lands = reduce ? CROSSFADE_MS : Math.round(FILL_MS * 0.55);
    for (let i = 0; i < filled; i++) later(i * FILL_STAGGER_MS + lands, () => haptic('tap'));
    if (result.hearts.left >= result.hearts.max) later((filled - 1) * FILL_STAGGER_MS + lands + 120, () => haptic('correct'));
    const filledBy = (filled - 1) * FILL_STAGGER_MS + (reduce ? CROSSFADE_MS : FILL_MS);
    later(Math.max(reduce ? CROSSFADE_MS : DRINK_MS, filledBy) + HOLD_MS, () => onRefilled(result.hearts));
  };

  const buyOne = async (): Promise<void> => {
    if (busy.current || !buy) return;
    busy.current = true;
    setPending('buy');
    setProblem(null);
    const failed = await buy();
    busy.current = false;
    setPending(null);
    if (failed === null) {
      haptic('correct');
      playSound('reward');
    } else setProblem(failed);
  };

  const again = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setPending('again');
    setProblem(null);
    const failed = await startAgain();
    if (failed === null) return;
    busy.current = false;
    setPending(null);
    setProblem(failed);
  };

  const working = pending !== null || drunk !== null;
  const count = potions === null || offline ? null : none ? t('potions.none') : t('potions.left', { count: formatNumber(potions, locale) });
  // With none left the card says where they come from, in words as plain to read as the rest; only its picture is faint.
  const does = t(none && !offline ? 'potions.foundIn' : 'potions.does');
  const tally =
    pending === 'potion' ? (
      <Loading style={[styles.working, dir.rtl ? styles.end : styles.start]} />
    ) : count ? (
      <Text style={[styles.count, dir.text, { color: colors.textPrimary }]}>{count}</Text>
    ) : null;
  const cardOff = !canDrink || (working && !drunk);

  return (
    <BottomSheet visible={visible} onClose={onLeave} dismissible={!working} testID="lesson-out">
      <SheetScrollView contentContainerStyle={styles.content}>
        <View style={styles.hearts}>
          <HeartRow hearts={drunk ?? hearts} size={SHEET_HEART} gap={spacing.sm} testID="out-heart" />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('hearts.out.title')}
        </Text>
        <Text style={[styles.did, { color: colors.textSecondary }]}>
          {right > 0 ? t('hearts.out.right', { count: formatNumber(right, locale) }) : t('hearts.out.taught')}
        </Text>

        <Pressable
          onPress={drinkOne}
          disabled={cardOff || drunk !== null}
          accessibilityRole="button"
          accessibilityLabel={[canDrink && !working ? t('potions.drink') : null, t('potions.name'), ...(none ? [count, does] : [does, count])].filter(Boolean).join(', ')}
          accessibilityHint={offline ? t('hearts.out.offline') : undefined}
          accessibilityState={{ disabled: cardOff || drunk !== null, busy: pending === 'potion' }}
          style={({ pressed }) => [
            styles.card,
            { backgroundColor: valley.card, borderColor: valley.line },
            pressed && canDrink && styles.pressed,
          ]}
          testID="out-potion"
        >
          <View style={[styles.cardTop, { flexDirection: dir.row }]}>
            <View style={!canDrink && styles.dimmed}>
              <PotionFlask size={CARD_POTION} drinking={drunk !== null} testID="out-flask" />
            </View>
            <View style={styles.cardWords}>
              <Text style={[styles.name, dir.text, { color: colors.textPrimary }]}>{t('potions.name')}</Text>
              {none ? tally : null}
              <Text style={[styles.does, dir.text, { color: colors.textSecondary }]}>{does}</Text>
              {none ? null : tally}
            </View>
          </View>
          {/*
           * The card is the sheet's main action while there is a potion to drink, so a full button across its foot says
           * so in the accent. It stays, dimmed, while one is drunk or the lesson restarts, so the card keeps its height.
           */}
          {!offline && (!none || drunk !== null) ? (
            <View
              testID="out-drink"
              style={[styles.drink, { backgroundColor: colors.accent, borderBottomColor: colors.accentLip }, (!canDrink || working) && styles.drinkOff]}
            >
              <Text style={[styles.drinkText, { color: colors.textOnAccent }]}>{t('potions.drink')}</Text>
            </View>
          ) : null}
        </Pressable>

        {none && buy && drunk === null ? (
          <ClayButton
            label={t('potions.buy', { price: formatNumber(POTION_GEWHER, locale) })}
            icon="gem"
            variant="outline"
            busy={pending === 'buy'}
            disabled={working && pending !== 'buy'}
            onPress={buyOne}
            testID="out-buy"
          />
        ) : null}
        {offline ? <Text style={[styles.note, { color: colors.textSecondary }]}>{t('hearts.out.offline')}</Text> : null}
        {problem ? (
          <Text style={[styles.note, { color: colors.textPrimary }]} accessibilityLiveRegion="polite">
            {problem}
          </Text>
        ) : null}

        <View style={styles.actions}>
          <ClayButton
            label={t('hearts.out.again')}
            tone="primary"
            variant={canDrink ? 'outline' : 'solid'}
            size="large"
            busy={pending === 'again'}
            disabled={working && pending !== 'again'}
            onPress={again}
          />
          {/* The quiet way out: well apart from Try again, no edge and no lip, a soft fill only while pressed. */}
          <Pressable
            onPress={onLeave}
            disabled={working}
            accessibilityRole="button"
            accessibilityState={{ disabled: working }}
            style={({ pressed }) => [styles.leave, { flexDirection: dir.row }, pressed && { backgroundColor: colors.controlTrack }, working && styles.leaveOff]}
            testID="out-leave"
          >
            <Icon name="sign-out" size={20} color={colors.textSecondary} style={dir.flip} grows />
            <Text style={[styles.leaveText, { color: colors.textSecondary }]}>{t('hearts.out.leave')}</Text>
          </Pressable>
        </View>
      </SheetScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.sm },
  hearts: { paddingVertical: spacing.xs },
  did: { fontSize: typography.sizes.text, textAlign: 'center' },
  title: { ...display(typography.sizes.title), textAlign: 'center' },
  card: {
    alignSelf: 'stretch',
    gap: spacing.sm,
    borderRadius: CARD.radius,
    borderWidth: CARD.edge,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm,
    minHeight: MIN_TOUCH_TARGET,
  },
  dimmed: { opacity: 0.45 },
  pressed: { opacity: pressedDim },
  cardTop: { alignItems: 'center', gap: spacing.md },
  cardWords: { flex: 1, gap: 2 },
  drink: { minHeight: DRINK_HEIGHT, borderRadius: radii.lg, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  drinkOff: { opacity: 0.5 },
  drinkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  does: { fontSize: typography.sizes.text },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  working: { marginTop: spacing.xs },
  start: { alignSelf: 'flex-start' },
  end: { alignSelf: 'flex-end' },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  actions: { alignSelf: 'stretch', marginTop: spacing.sm },
  leave: { minHeight: LEAVE_HEIGHT, marginTop: spacing.lg, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  leaveOff: { opacity: 0.5 },
  leaveText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
