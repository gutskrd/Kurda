import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { FRIEND_CODE_INK, friendCodeText, friendCodeUrl } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { SITE_ORIGIN } from '../feed/api';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { FriendCodeArt } from './FriendCodeScreen';

/** The picture on each way. */
const ART = 56;

/**
 * Two ways to become friends without typing: hold up your own code, or read a friend's with the camera. Each is a large
 * picture of what it does. Only an account that others can follow has a code to show.
 */
export function AddFriendWays(): React.JSX.Element {
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const way = [styles.way, { backgroundColor: colors.glassFill }];
  return (
    <ReachGroup gap={spacing.sm}>
      <View style={[styles.ways, { flexDirection: dir.row }]}>
        {user?.knownAdult === true ? (
          <PressableScale style={way} onPress={() => navigation.navigate('FriendCode')} accessibilityRole="button" accessibilityLabel={t('friendCode.title')} testID="friends-code">
            <View style={[styles.art, { backgroundColor: FRIEND_CODE_INK.paper }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
              <FriendCodeArt text={friendCodeText(friendCodeUrl(SITE_ORIGIN, user.id))} size={ART - spacing.sm} label="" />
            </View>
            <Text style={[styles.word, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.heading}>{t('friendCode.title')}</Text>
          </PressableScale>
        ) : null}
        <PressableScale style={way} onPress={() => navigation.navigate('ScanCode')} accessibilityRole="button" accessibilityLabel={t('friendCode.scan')} testID="friends-scan">
          <View style={[styles.art, { backgroundColor: colors.accentSoft }]}>
            <Icon name="scan" size={36} color={colors.accentText} />
          </View>
          <Text style={[styles.word, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.heading}>{t('friendCode.scan')}</Text>
        </PressableScale>
      </View>
    </ReachGroup>
  );
}

const styles = StyleSheet.create({
  ways: { gap: spacing.sm },
  way: { flex: 1, alignItems: 'center', gap: spacing.sm, borderRadius: radii.lg, paddingVertical: spacing.md, paddingHorizontal: spacing.sm },
  art: { width: ART, height: ART, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  word: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
