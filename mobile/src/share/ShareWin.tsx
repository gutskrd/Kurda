import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { HeaderButton } from '../navigation/HeaderButton';
import { ClayButton } from '../theme/glass';
import { shareOut } from './shareOut';

/**
 * "Share" on a win: a finished lesson, a streak milestone, a badge, a good league week. Offered, never pushed:
 * one neutral pill beside the main action, with no reward and no repeat prompt. Felt only as the soft press every
 * button gives (feedback/haptics.ts), as with the app's other Share buttons. `corner` draws it as a page's icon button,
 * for a page whose foot has enough to choose from.
 */
export function ShareWin({ text, corner, style, testID }: { text: string; corner?: boolean; style?: StyleProp<ViewStyle>; testID?: string }): React.JSX.Element {
  return <SharePill onPress={() => shareOut(text)} corner={corner} style={style} testID={testID} />;
}

/** The pill alone, for a win with more ways to share it (ShareCard.tsx). */
export function SharePill({
  onPress,
  corner = false,
  style,
  testID = 'share-win',
}: {
  onPress: () => void;
  corner?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  if (corner) return <HeaderButton icon="share" label={t('share.title')} onPress={onPress} testID={testID} />;
  return <ClayButton label={t('share.title')} icon="share" tone="neutral" onPress={onPress} style={[styles.own, style]} testID={testID} />;
}

const styles = StyleSheet.create({
  // Sized to its label: full width would compete with the main action beside it.
  own: { alignSelf: 'center' },
});
