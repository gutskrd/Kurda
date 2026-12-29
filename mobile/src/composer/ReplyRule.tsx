import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DEFAULT_REPLY_RULE, REPLY_RULES, isReplyRule, type ReplyRule } from '@kurda/shared';
import { Text } from '../theme/Text';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { FilterOption, FilterOptions } from '../theme/FilterSheet';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { WordRuler } from '../theme/WordRuler';
import { radii, spacing, typography } from '../theme/tokens';

/** Who may reply to a post: its chip in the composer's foot, the sheet that chooses, and the writer's last choice. */

const GLYPH: Record<ReplyRule, IconName> = { anyone: 'globe', friends: 'people', author: 'person' };
/** The rule in full, as a screen reader says the chip. */
const CHIP: Record<ReplyRule, TranslationKey> = { anyone: 'replyRule.chip.anyone', friends: 'replyRule.chip.friends', author: 'replyRule.chip.author' };
/** Each row of the sheet, and the chip's own words: the full sentence would not fit beside the count and Post on a phone. */
const ROW: Record<ReplyRule, TranslationKey> = { anyone: 'replyRule.anyone', friends: 'replyRule.friends', author: 'replyRule.author' };

/** What a reader who may not reply is told in place of the reply bar, by the post's rule. */
export function repliesClosedKey(rule: ReplyRule | undefined): TranslationKey {
  return rule === 'friends' ? 'replies.friendsOnly' : 'replies.authorOnly';
}

/** What the chip holds beside its word: its padding, the two pictures and the gaps, and a point to spare. */
const AROUND_WORD = 2 * spacing.ms + 16 + 12 + 2 * spacing.xs + 1;
/** The chip with its picture alone. */
export const REPLY_PICTURE = 2 * spacing.ms + 16 + 12 + spacing.xs;

/**
 * The chip at the start of the composer's foot, saying who may reply; a press opens the sheet. It has the room the
 * count and Post leave: where its word would be cut, its picture stands alone.
 */
export function ReplyRuleChip({ rule, onPress }: { rule: ReplyRule; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const word = t(ROW[rule]);
  const [room, setRoom] = useState(Infinity);
  const [needs, setNeeds] = useState(0);
  return (
    <View style={[styles.slot, { flexDirection: dir.row }]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <WordRuler words={[word]} style={styles.chipText} onWidths={([width]) => setNeeds(width! + AROUND_WORD)} />
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t(CHIP[rule])}
        accessibilityHint={t('replyRule.title')}
        testID="composer-reply-rule"
        style={({ pressed }) => [styles.chip, { flexDirection: dir.row, backgroundColor: colors.controlTrack }, pressed && heldDim]}
      >
        <Icon name={GLYPH[rule]} size={16} color={colors.primary} />
        {needs <= room ? (
          <Text style={[styles.chipText, { color: colors.primary }]} numberOfLines={1}>
            {word}
          </Text>
        ) : null}
        <Icon name="chevron-down" size={12} color={colors.primary} />
      </Pressable>
    </View>
  );
}

/**
 * Choosing who may reply: anyone, the writer's friends, or the writer alone, each picked with a tick and a
 * selection tick felt; the writer may always answer their own post. `onChange` hears each pick, Done closes.
 */
export function ReplyRuleSheet({
  visible,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: ReplyRule;
  onChange: (rule: ReplyRule) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('replyRule.title')} testID="reply-rule-sheet">
      <View style={styles.body}>
        <FilterOptions label={t('replyRule.title')}>
          {REPLY_RULES.map((rule) => (
            <FilterOption key={rule} label={t(ROW[rule])} icon={GLYPH[rule]} on={value === rule} onPress={() => onChange(rule)} />
          ))}
        </FilterOptions>
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('replyRule.note')}</Text>
        <ClayButton label={t('common.done')} tone="primary" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const lastKey = (userId: string): string => `composer.replyRule:${userId}`;

/** The rule this writer last chose on this phone, or anyone. */
export async function loadReplyRule(userId: string, store: DeviceStore = deviceStore): Promise<ReplyRule> {
  try {
    const kept = await store.get(lastKey(userId));
    return isReplyRule(kept) ? kept : DEFAULT_REPLY_RULE;
  } catch {
    return DEFAULT_REPLY_RULE;
  }
}

/** Keeps the writer's choice as their next post's starting rule. */
export async function saveReplyRule(userId: string, rule: ReplyRule, store: DeviceStore = deviceStore): Promise<void> {
  try {
    await store.set(lastKey(userId), rule);
  } catch {
    // Not kept: the next post starts open to anyone.
  }
}

const styles = StyleSheet.create({
  slot: { flex: 1, minWidth: REPLY_PICTURE },
  // Drawn smaller than a fingertip; the Pressable makes up its reach.
  chip: { flexShrink: 1, alignItems: 'center', gap: spacing.xs, minHeight: 32, paddingHorizontal: spacing.ms, borderRadius: radii.pill },
  chipText: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  body: { gap: spacing.sm, paddingBottom: spacing.sm },
  note: { fontSize: typography.sizes.text },
});
