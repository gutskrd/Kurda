import { StyleSheet, type PressableProps } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ROJ_H, ROJ_W, type ChatRoj } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { RojPaint } from '../roj/RojPicture';
import { PressableScale } from '../theme/MotionParts';
import { Picture } from '../theme/Picture';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { usePlate } from './ground/ChatGround';

/**
 * Over a message that answers someone's day: whose day, and its picture small, which opens it. Once the day is over
 * there is only a line saying so.
 */

const WIDTH = 84;
const HEIGHT = Math.round((WIDTH * ROJ_H) / ROJ_W);

export function RojQuote({
  roj,
  words,
  mine,
  other,
  onHold,
  a11y,
}: {
  roj: ChatRoj;
  /** What was answered, read out with the picture. */
  words: string;
  /** The answer is the reader's, so the day is the other person's. */
  mine: boolean;
  other: { id: string; name: string };
  onHold: () => void;
  a11y: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const plate = usePlate();
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const whose = mine ? t('roj.card.theirs', { name: other.name }) : t('roj.card.yours');
  if (!roj.open) return <Text style={[styles.line, plate, dir.text, { color: colors.textSecondary }]}>{t('roj.over')}</Text>;
  const open = (): void => navigation.navigate('Roj', { ...(mine ? { userId: other.id } : null), ...(roj.memoryId ? { memoryId: roj.memoryId } : null), itemId: roj.id });
  return (
    <>
      <Text style={[styles.line, plate, dir.text, { color: colors.textSecondary }]} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {whose}
      </Text>
      <PressableScale
        onPress={open}
        onLongPress={onHold}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel={`${whose}, ${words}`}
        {...a11y}
        style={styles.picture}
        testID="roj-quote"
      >
        {roj.picture ? <Picture uri={roj.picture} style={styles.fill} accessible={false} /> : <RojPaint item={roj} width={WIDTH} owner={mine ? other.name : undefined} />}
      </PressableScale>
    </>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: typography.sizes.text, marginHorizontal: spacing.xs },
  picture: { width: WIDTH, height: HEIGHT, borderRadius: radii.md, overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
});
