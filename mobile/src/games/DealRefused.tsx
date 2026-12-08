/**
 * Why a one-phone deal could not be made, said truthfully: today's free round already played (with when the next one
 * comes, and Hevalo+ only for a known adult who could join), or the given sentence for anything else. The same notice
 * stands on a solo game's start once its free round is played.
 */
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { DAILY_PLAY_USED } from '@kurda/shared';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { plusOfferAllowed } from '../gifts/nudges';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { Note } from '../stories/ui';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';

/** A refused deal: the server's error where there was one, and the sentence to show when it is not the daily limit. */
export interface DealRefusal {
  error: ApiError | null;
  otherwise: TranslationKey;
}

export function DealRefused({ refusal }: { refusal: DealRefusal }): React.JSX.Element {
  const { t } = useI18n();
  if (refusal.error?.code === DAILY_PLAY_USED) return <DailyRoundUsed text={describeError(refusal.error, t)} />;
  return (
    <Note tone="danger" live>
      {t(refusal.otherwise)}
    </Note>
  );
}

/** Today's free round is played: not a fault, so said calmly, with when the next comes and the way to play on. */
export function DailyRoundUsed({ text }: { text: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const offerPlus = useCanBuy('plus') && PLUS_PAGE_OPEN && plusOfferAllowed(user);
  return (
    <View style={styles.daily}>
      <Note icon="clock" live>
        {text}
      </Note>
      {offerPlus ? (
        <Pressable onPress={() => navigation.navigate('Plus')} accessibilityRole="link" style={({ pressed }) => [styles.plus, pressed && heldDim]}>
          <Text style={[styles.plusText, { color: colors.primary }]}>{t('games.daily.plus')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  daily: { gap: spacing.xs },
  plus: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.sm },
  plusText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
