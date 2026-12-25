import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ROJ_ANSWERS, ROJ_AUDIENCES, ROJ_WHO, settledRojWho, type RojAnswers, type RojAudience, type RojWho } from '@kurda/shared';
import type { Translate } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { deviceStore } from '../keyboard/deviceStore';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { ON_MEDIA } from '../theme/MediaGlass';
import { pressedDim } from '../theme/motion';
import { heldDim } from '../theme/MotionParts';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/**
 * Who a day is for: the two questions, who sees it and who may react, each answered with a picture and a word. The
 * same small pictures stand on the button beside Share, so what was chosen is seen before it goes out.
 */

type Someone = RojAudience | RojAnswers;
const GLYPH: Record<Someone, IconName> = { friends: 'people', everyone: 'globe', nobody: 'block' };
const WORD: Record<Someone, TranslationKey> = { friends: 'roj.who.friends', everyone: 'roj.who.everyone', nobody: 'roj.who.nobody' };

/** The picture of who sees it, for a button on your own day. */
export const whoGlyph = (who: RojWho): IconName => GLYPH[who.audience];

/** Both questions with their answers, as a button with only pictures is read out. */
export const whoSaid = (who: RojWho, t: Translate): string => `${t('roj.who.see')} ${t(WORD[who.audience])}. ${t('roj.who.react')} ${t(WORD[who.answers])}`;

const lastKey = (userId: string): string => `roj.who:${userId}`;

/** Who the next day is for: as this person last chose it on this phone, friends until they do. */
export function useRojWho(start?: RojWho): { who: RojWho; choose: (who: RojWho) => void } {
  const { user } = useAuth();
  const adult = user?.knownAdult === true;
  const [who, setWho] = useState<RojWho>(start ?? ROJ_WHO);
  const chosen = useRef(start !== undefined);
  const key = user ? lastKey(user.id) : null;
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    void deviceStore.get(key).then((kept) => {
      const [audience, answers] = (kept ?? '').split('/');
      const seen = ROJ_AUDIENCES.find((a) => a === audience);
      const answer = ROJ_ANSWERS.find((a) => a === answers);
      if (live && !chosen.current && seen && answer) setWho({ audience: seen, answers: answer });
    });
    return () => {
      live = false;
    };
  }, [key]);
  const choose = (next: RojWho): void => {
    chosen.current = true;
    setWho(next);
    if (key) void deviceStore.set(key, `${next.audience}/${next.answers}`);
  };
  return { who: settledRojWho(who, adult), choose };
}

/** Beside Share: who sees it, and who may react to it. A press opens the sheet. */
export function WhoButton({ who, onPress }: { who: RojWho; onPress: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={whoSaid(who, t)}
      testID="roj-who"
      reachSize={{ height: BUTTON }}
      style={({ pressed }) => [styles.button, { flexDirection: dir.row }, pressed && heldDim]}
    >
      <Icon name={GLYPH[who.audience]} size={20} color={ON_MEDIA.ink} />
      <Text style={styles.buttonText} numberOfLines={1}>
        {t(WORD[who.audience])}
      </Text>
      <View style={styles.rule} />
      <Icon name="smiley-fill" size={20} color={ON_MEDIA.ink} />
      <Icon name={GLYPH[who.answers]} size={18} color={ON_MEDIA.ink} />
      <Icon name="chevron-down" size={14} color={ON_MEDIA.ink} />
    </Pressable>
  );
}

/** One question with its answers side by side, equal in size, so none is above another. */
function Question<T extends Someone>({ ask, of, value, onChange, testID }: { ask: string; of: readonly T[]; value: T; onChange: (to: T) => void; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={styles.question}>
      <Text style={[styles.ask, dir.text, { color: colors.textPrimary }]}>{ask}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={ask} style={[styles.tiles, { flexDirection: dir.row }]}>
        <ReachGroup gap={spacing.sm}>
          {of.map((one) => {
            const on = one === value;
            const ink = on ? colors.chosenInk : colors.textPrimary;
            return (
              <Pressable
                key={one}
                onPress={() => {
                  if (on) return;
                  haptic('select');
                  onChange(one);
                }}
                haptic={false}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t(WORD[one])}
                testID={`${testID}-${one}`}
                style={({ pressed }) => [
                  styles.tile,
                  { backgroundColor: on ? colors.chosenFill : colors.controlTrack, borderColor: on ? colors.chosenEdge : 'transparent', opacity: pressed ? pressedDim : 1 },
                ]}
              >
                <Icon name={GLYPH[one]} size={32} color={ink} />
                <Text style={[styles.word, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {t(WORD[one])}
                </Text>
              </Pressable>
            );
          })}
        </ReachGroup>
      </View>
    </View>
  );
}

/** The sheet. Only an adult is asked who sees it; under 18 it is friends, and the sheet asks who may react. */
export function WhoSheet({ visible, who, onChange, onClose }: { visible: boolean; who: RojWho; onChange: (who: RojWho) => void; onClose: () => void }): React.JSX.Element {
  const { user } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const adult = user?.knownAdult === true;
  const all = who.audience === 'everyone';
  /** Opened to everyone, reactions open with it; whoever had closed them keeps them closed. */
  const see = (audience: RojAudience): void => onChange(settledRojWho({ audience, answers: audience === 'everyone' && who.answers === 'friends' ? 'everyone' : who.answers }, adult));
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('roj.mine')} testID="roj-who-sheet">
      <View style={styles.sheet}>
        {adult ? <Question ask={t('roj.who.see')} of={ROJ_AUDIENCES} value={who.audience} onChange={see} testID="roj-see" /> : null}
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t(all ? 'roj.who.all' : 'roj.make.who')}</Text>
        <Question
          ask={t('roj.who.react')}
          of={all ? ROJ_ANSWERS : ROJ_ANSWERS.filter((a) => a !== 'everyone')}
          value={who.answers}
          onChange={(answers) => onChange({ ...who, answers })}
          testID="roj-answers"
        />
        <ClayButton label={t('common.done')} tone="primary" size="large" onPress={onClose} testID="roj-who-done" />
      </View>
    </BottomSheet>
  );
}

const BUTTON = 40;

const styles = StyleSheet.create({
  button: { alignItems: 'center', gap: spacing.sm, height: BUTTON, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.14)' },
  buttonText: { flexShrink: 1, color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  rule: { width: 1, height: 18, marginHorizontal: spacing.xs, backgroundColor: ON_MEDIA.rim },
  sheet: { gap: spacing.md, paddingBottom: spacing.sm },
  question: { gap: spacing.sm },
  ask: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  tiles: { gap: spacing.sm },
  tile: { flex: 1, minHeight: 92, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radii.lg, borderWidth: 2 },
  word: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  note: { fontSize: typography.sizes.text },
});
