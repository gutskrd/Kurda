import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { POLL_CHOICE_MAX, POLL_DAYS, POLL_MAX_CHOICES, POLL_MIN_CHOICES, postTextLength, type PollDays, type PollDraft } from '@kurda/shared';
import { Text, TextInput } from '../theme/Text';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { PaperHost } from '../letters/usePaperScroll';
import { useDirection } from '../reports/direction';
import { FilterPill, FilterPills } from '../theme/FilterSheet';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/** The poll being written under a post's words: its choices, how long it stays open, and the way to take it off. */

const LENGTH: Record<PollDays, TranslationKey> = { 1: 'composer.poll.oneDay', 3: 'composer.poll.threeDays', 7: 'composer.poll.oneWeek' };

/** A choice's count shows once this few characters are left, so a short answer is not watched as it is typed. */
const COUNT_FROM = 10;
/** How much shows under the choice being typed: the next one, or the way to add one, in points. */
const NEXT_SHOWS = 68;

/**
 * Two choices to start, up to four, each at most `POLL_CHOICE_MAX` characters; the third and fourth can be taken out
 * again, and a new one takes the cursor. The question is the post's own words, above. The keyboard's key goes from choice
 * to choice, and `reveal` keeps the one being typed in sight with the next under it.
 */
export function PollEditor({
  poll,
  onChange,
  onRemove,
  reveal,
}: {
  poll: PollDraft;
  onChange: (poll: PollDraft) => void;
  onRemove: () => void;
  reveal?: PaperHost['reveal'];
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const fields = useRef<Array<TextInput | null>>([]);
  // The choice just added, which takes the cursor once it is on the screen.
  const [added, setAdded] = useState<number | null>(null);
  useEffect(() => {
    if (added === null) return;
    fields.current[added]?.focus();
    setAdded(null);
  }, [added]);

  const setChoice = (i: number, text: string) => onChange({ ...poll, choices: poll.choices.map((c, j) => (j === i ? text : c)) });
  const addChoice = () => {
    if (poll.choices.length >= POLL_MAX_CHOICES) return;
    onChange({ ...poll, choices: [...poll.choices, ''] });
    setAdded(poll.choices.length);
  };
  const removeChoice = (i: number) => onChange({ ...poll, choices: poll.choices.filter((_, j) => j !== i) });

  return (
    <View style={[styles.card, { borderColor: colors.separator }]} testID="composer-poll">
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Icon name="poll" size={18} color={colors.textSecondary} grows />
        <Text style={[styles.heading, dir.text, { color: colors.textSecondary }]}>{t('poll.name')}</Text>
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={t('composer.poll.remove')} reach="open" style={({ pressed }) => [styles.close, pressed && heldDim]}>
          <Icon name="close" size={18} color={colors.textSecondary} />
        </Pressable>
      </View>

      {poll.choices.map((choice, i) => {
        const left = POLL_CHOICE_MAX - postTextLength(choice);
        const label = t('composer.poll.choice', { n: i + 1 });
        // The first two are the least a poll has; only those after them can go.
        const removable = i >= POLL_MIN_CHOICES;
        const last = i === poll.choices.length - 1;
        return (
          <View key={i} style={[styles.choiceRow, { flexDirection: dir.row }]}>
            <View style={[styles.field, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
              <TextInput
                ref={(el) => {
                  fields.current[i] = el;
                }}
                value={choice}
                onChangeText={(text) => setChoice(i, text)}
                placeholder={label}
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel={label}
                maxLength={POLL_CHOICE_MAX}
                returnKeyType={last ? 'done' : 'next'}
                submitBehavior={last ? 'blurAndSubmit' : 'submit'}
                onSubmitEditing={() => fields.current[i + 1]?.focus()}
                onFocus={() => reveal?.(fields.current[i] as unknown as View, { room: NEXT_SHOWS })}
                onBlur={() => reveal?.(null)}
                style={[styles.input, dir.own, { color: colors.textPrimary }]}
                testID={`composer-poll-choice-${i}`}
              />
              {left <= COUNT_FROM ? (
                <Text style={[styles.left, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
                  {t('composer.left', { count: left })}
                </Text>
              ) : null}
            </View>
            {removable ? (
              <Pressable
                onPress={() => removeChoice(i)}
                accessibilityRole="button"
                accessibilityLabel={t('composer.poll.removeChoice', { n: i + 1 })}
                style={({ pressed }) => [styles.remove, pressed && heldDim]}
              >
                <Icon name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        );
      })}

      {poll.choices.length < POLL_MAX_CHOICES ? (
        <Pressable
          onPress={addChoice}
          accessibilityRole="button"
          accessibilityLabel={t('composer.poll.addChoice')}
          style={({ pressed }) => [styles.add, { flexDirection: dir.row, alignSelf: dir.row === 'row-reverse' ? 'flex-end' : 'flex-start' }, pressed && heldDim]}
        >
          <Icon name="plus" size={16} color={colors.primary} grows />
          <Text style={[styles.addText, { color: colors.primary }]}>{t('composer.poll.addChoice')}</Text>
        </Pressable>
      ) : null}

      <Text style={[styles.heading, dir.text, { color: colors.textSecondary }]}>{t('composer.poll.length')}</Text>
      <FilterPills label={t('composer.poll.length')}>
        {POLL_DAYS.map((days) => (
          <FilterPill key={days} label={t(LENGTH[days])} on={poll.days === days} onPress={() => onChange({ ...poll, days })} />
        ))}
      </FilterPills>
    </View>
  );
}

/** A posted poll in an edit: its choices as they went up, which cannot change. */
export function PollLocked({ choices }: { choices: readonly string[] }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.card, { borderColor: colors.separator }]} testID="composer-poll-locked">
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Icon name="poll" size={18} color={colors.textSecondary} grows />
        <Text style={[styles.heading, dir.text, { color: colors.textSecondary }]}>{t('poll.name')}</Text>
      </View>
      {choices.map((choice, i) => (
        <View key={i} style={[styles.lockedChoice, { backgroundColor: colors.controlTrack }]}>
          <Text style={[styles.lockedText, dir.free, { color: colors.textPrimary }]}>{choice}</Text>
        </View>
      ))}
      <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('composer.poll.locked')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // A hairline frame with nothing filled inside it, so the choices' own grey fields read as the places to type.
  card: { gap: spacing.sm, padding: spacing.ms, borderRadius: radii.md, borderWidth: StyleSheet.hairlineWidth },
  head: { alignItems: 'center', gap: spacing.xs, minHeight: 28 },
  heading: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  close: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  choiceRow: { alignItems: 'center', gap: spacing.xs },
  field: { flex: 1, alignItems: 'center', borderRadius: radii.md, paddingHorizontal: spacing.md },
  input: { flex: 1, minHeight: MIN_TOUCH_TARGET, fontSize: typography.sizes.text },
  left: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  remove: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  add: { alignItems: 'center', gap: spacing.xs, minHeight: MIN_TOUCH_TARGET },
  addText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  lockedChoice: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radii.md },
  lockedText: { fontSize: typography.sizes.text },
  note: { fontSize: typography.sizes.text },
});
