import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { postWaySvg, type PostWay, type RojWho } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import { ON_MEDIA } from '../theme/MediaGlass';
import { Text } from '../theme/Text';
import { fitted, fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { WordRuler } from '../theme/WordRuler';
import { WhoButton } from './RojWho';

/**
 * Where a thing made on the "+" screen goes: on your day, for 24 hours, or into a post, which stays. Two buttons of one
 * size and colour, a picture and a word each, so neither is chosen beforehand. Who sees a day stands under its button;
 * a post asks the same on its own page, which comes next.
 */
export function RojOrPost({ who, onWho, onDay, onPost }: { who: RojWho; onWho: () => void; onDay: () => void; onPost: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const [room, setRoom] = useState(0);
  const [widest, setWidest] = useState(0);
  // Every word shrinks as far as the longest must, so the two buttons read as a pair.
  const fit = room > 0 && widest > 0 ? ((room - GAP) / 2 - AROUND_WORDS) / widest : 1;
  const words = [t('roj.mine'), t('roj.make.dayLasts'), t('post.button'), t('roj.make.postStays')];
  return (
    <View style={[styles.block, { alignItems: dir.row === 'row-reverse' ? 'flex-end' : 'flex-start' }]}>
      <View style={[styles.row, { flexDirection: dir.row }]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        <WordRuler words={words} style={[styles.word, styles.name]} maxFontSizeMultiplier={fontScaleCap.fixedBox} onWidths={(widths) => setWidest(Math.max(...widths))} />
        <Place way="day" label={words[0]!} lasts={words[1]!} fit={fit} onPress={onDay} testID="roj-make-day" />
        <Place way="photos" label={words[2]!} lasts={words[3]!} fit={fit} onPress={onPost} testID="roj-make-post" />
      </View>
      <WhoButton who={who} onPress={onWho} brief />
    </View>
  );
}

const ART = 34;
const GAP = spacing.ms;
/** What a button holds beside its words: its padding, its picture and the space between, and a point to spare. */
const AROUND_WORDS = 2 * spacing.sm + ART + spacing.sm + 1;

function Place({
  way,
  label,
  lasts,
  fit,
  onPress,
  testID,
}: {
  way: PostWay;
  label: string;
  /** How long it is there. */
  lasts: string;
  /** How far its words shrink. */
  fit: number;
  onPress: () => void;
  testID: string;
}): React.JSX.Element {
  const dir = useDirection();
  const art = useMemo(() => postWaySvg({ way, dark: false, size: ART }), [way]);
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}, ${lasts}`} testID={testID} style={[styles.place, { flexDirection: dir.row }]}>
      <SvgXml xml={art} width={ART} height={ART} />
      <View style={styles.words}>
        {[label, lasts].map((line, i) => (
          <Text key={line} style={[styles.word, dir.text, i === 0 && styles.name, { fontSize: fitted(typography.sizes.text, fit) }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
            {line}
          </Text>
        ))}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  row: { alignSelf: 'stretch', gap: GAP },
  place: { flex: 1, minHeight: 64, borderRadius: radii.lg, backgroundColor: ON_MEDIA.ink, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm },
  words: { flexShrink: 1 },
  word: { color: '#17242B', fontSize: typography.sizes.text },
  name: { fontWeight: typography.weights.semibold },
});
