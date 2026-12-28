import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { LETTER_BIRD_GEWHER, LETTER_BIRD_ORDER, LETTER_BIRD_PRICE, REWARD_GOLD, isMembersBird, letterBirdPrice } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useZerValue } from '../shop/value';
import type { TranslationKey } from '../i18n/translations';
import { formatNumber, sideBySide } from '../i18n/format';
import { ClayButton } from '../theme/glass';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { Icon } from '../theme/Icon';
import { BirdBadge } from './LetterParts';
import { useDirection } from '../reports/direction';

/** Each bird's accessible name, by its index in shared LETTER_BIRDS. */
export const BIRD_NAMES: readonly TranslationKey[] = [
  'letters.bird.grey',
  'letters.bird.sky',
  'letters.bird.rose',
  'letters.bird.green',
  'letters.bird.brown',
  'letters.bird.teal',
  'letters.bird.white',
  'letters.bird.violet',
  'letters.bird.gold',
];

/**
 * Choosing your bird under your window, where the sill's bird takes the picked colour, as on the website
 * (web/src/letters/BirdPicker.tsx). The first bird is free; changing later costs Zêr (shared `letterBirdPrice`), and the
 * price and balance show before anything is paid. The golden bird, on a row of its own, is free to Hevalo+ members and
 * locked for anyone else; `onSeePlus` is there only for a known adult who could join. Where the server sells birds for
 * gems too (`gewher`), a bird that costs can be had for `LETTER_BIRD_GEWHER` gems instead, and while the gems fall short
 * the button says learning earns them. The birds are a radio group, each named by its colour.
 */
export function BirdPicker({
  first,
  current,
  before,
  member,
  onSeePlus,
  picked,
  zer,
  gewher,
  busy,
  error,
  onPick,
  onConfirm,
  onConfirmGems,
  onCancel,
}: {
  /** Choosing for the first time, for free; otherwise changing, for Zêr. */
  first: boolean;
  current: number;
  /** Under the golden bird, the bird it goes back to (`LettersHome.birdBefore`). */
  before: number | null;
  /** A Hevalo+ member, who may have the golden bird. */
  member: boolean;
  onSeePlus?: () => void;
  picked: number;
  zer: number;
  /** The gems held, from a server that sells birds for gems; missing otherwise. */
  gewher?: number;
  busy: boolean;
  error: string | null;
  onPick: (bird: number) => void;
  onConfirm: () => void;
  /** Pays for the bird in gems instead of Zêr. */
  onConfirmGems?: () => void;
  onCancel: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  // Right to left, the first bird is on the right, as on the website and in the shop.
  const dir = useDirection();
  const number = (n: number): string => formatNumber(n, locale);
  const value = useZerValue();
  const price = letterBirdPrice({ chosen: !first, current, before, member }, picked);
  const short = price ? Math.max(0, price - zer) : 0;
  const same = !first && picked === current;
  // Gems are offered only for a bird that costs, and only where the server sells it for them.
  const gems = price && typeof gewher === 'number' && onConfirmGems ? gewher : null;
  const gemsShort = gems === null ? 0 : Math.max(0, LETTER_BIRD_GEWHER - gems);
  // Which of the two buttons was pressed, so only that one waits while the other stays still.
  const [paying, setPaying] = useState<'zer' | 'gewher'>('zer');
  const title = first ? t('letters.bird.chooseTitle') : t('letters.bird.changeTitle');
  const radio = (bird: number): React.JSX.Element => {
    const name = t(BIRD_NAMES[bird]!);
    const mine = !first && bird === current;
    const members = isMembersBird(bird);
    return (
      <PressableScale
        key={bird}
        accessibilityHint={members ? (member ? t('letters.bird.goldFree') : t('bundle.plus.locked')) : undefined}
        onPress={() => onPick(bird)}
        disabled={busy}
        accessibilityRole="radio"
        accessibilityState={{ checked: bird === picked, disabled: busy }}
        accessibilityLabel={mine ? t('letters.bird.yours', { name }) : name}
        testID={`letters-bird-${bird}`}
        style={[styles.bird, { borderColor: bird === picked ? colors.primary : 'transparent' }]}
      >
        <BirdBadge bird={bird} size={48} />
        {mine ? <View style={[styles.mine, { backgroundColor: colors.textPrimary, borderColor: colors.surface }]} /> : null}
        {members ? (
          <View style={[styles.crown, { backgroundColor: colors.gold, borderColor: colors.surface }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="crown" size={11} color={REWARD_GOLD.light.onGold} />
          </View>
        ) : null}
      </PressableScale>
    );
  };
  return (
    <View style={styles.picker} testID="letters-bird-picker">
      <Text style={[styles.status, styles.strong, { color: colors.textPrimary }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.status, { color: colors.textSecondary }]}>
        {first ? t('letters.bird.chooseLead') : t('letters.bird.changeLead', { price: number(LETTER_BIRD_PRICE), zer: number(zer) })}
      </Text>
      {/* What the price is worth, on its own line so it is never read as the balance's. */}
      {!first ? <Text style={[styles.status, { color: colors.textSecondary }]}>{sideBySide([`${number(LETTER_BIRD_PRICE)} Zêr`, value(LETTER_BIRD_PRICE)], locale)}</Text> : null}
      {!first && typeof gewher === 'number' && onConfirmGems ? (
        <Text style={[styles.status, { color: colors.textSecondary }]} testID="letters-bird-gems-lead">
          {t('letters.bird.gemsLead', { price: number(LETTER_BIRD_GEWHER), count: number(gewher) })}
        </Text>
      ) : null}
      <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={title}>
        <View style={[styles.birds, { flexDirection: dir.row }]}>{LETTER_BIRD_ORDER.filter(isMembersBird).map(radio)}</View>
        <View style={[styles.birds, { flexDirection: dir.row }]}>{LETTER_BIRD_ORDER.filter((bird) => !isMembersBird(bird)).map(radio)}</View>
      </View>
      {isMembersBird(picked) && !same ? (
        <View style={[styles.note, { flexDirection: dir.row }]}>
          {price === null ? <Icon name="lock" size={15} color={colors.textSecondary} grows /> : null}
          <Text style={[styles.status, { color: colors.textSecondary }]}>{price === null ? t('bundle.plus.locked') : t('letters.bird.goldFree')}</Text>
        </View>
      ) : null}
      {short > 0 ? <Text style={[styles.status, { color: colors.textPrimary }]}>{t('letters.bird.short', { count: number(short) })}</Text> : null}
      {error ? (
        <Text style={[styles.status, { color: colors.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      {price === null ? (
        onSeePlus ? <ClayButton label={t('shop.plus.see')} icon="crown" onPress={onSeePlus} style={styles.action} testID="letters-bird-see-plus" /> : null
      ) : (
        <ClayButton
          label={price === 0 ? t('letters.bird.choose') : t('letters.bird.buy', { price: number(price) })}
          onPress={() => {
            setPaying('zer');
            onConfirm();
          }}
          tone="primary"
          busy={busy && paying === 'zer'}
          disabled={same || short > 0 || busy}
          style={styles.action}
          testID="letters-bird-confirm"
        />
      )}
      {gems !== null ? (
        <ClayButton
          label={t('letters.bird.buyGems', { price: number(LETTER_BIRD_GEWHER) })}
          icon="gem"
          onPress={() => {
            setPaying('gewher');
            onConfirmGems?.();
          }}
          variant="outline"
          busy={busy && paying === 'gewher'}
          disabled={same || gemsShort > 0 || busy}
          whyDisabled={gemsShort > 0 && !same ? t('gems.short', { count: number(gemsShort) }) : null}
          style={styles.action}
          testID="letters-bird-confirm-gems"
        />
      ) : null}
      {!first ? <ClayButton label={t('letters.bird.keep')} onPress={onCancel} variant="outline" disabled={busy} style={styles.action} testID="letters-bird-keep" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch' },
  status: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', maxWidth: 360 },
  strong: { fontWeight: typography.weights.bold },
  // Two even rows of four.
  birds: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, maxWidth: 4 * (48 + 10) + 3 * spacing.sm + 2 },
  // Each bird a round button at least a finger wide; the picked one ringed in violet.
  bird: { minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', padding: 3, borderWidth: 2, borderRadius: radii.pill },
  // The members' golden bird leads on a row of its own, above two even rows of four.
  group: { alignItems: 'center', gap: spacing.sm, marginVertical: spacing.xs },
  // Its crown, in gold wherever it is offered.
  crown: { position: 'absolute', top: -2, right: -2, width: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: radii.pill },
  note: { alignItems: 'center', gap: spacing.xs },
  // A small dot marks your current bird while choosing another.
  mine: { position: 'absolute', right: 2, bottom: 2, width: 12, height: 12, borderWidth: 2, borderRadius: radii.pill },
  action: { alignSelf: 'stretch' },
});
