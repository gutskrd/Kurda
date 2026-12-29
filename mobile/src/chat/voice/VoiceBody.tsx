import { useRef, useState } from 'react';
import { StyleSheet, View, type PressableProps } from 'react-native';
import { useAudioPlayerStatus } from 'expo-audio';
import { CHAT_VOICE_KEPT_DAYS } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import { formatNumber } from '../../i18n/format';
import { useI18n } from '../../i18n/I18nContext';
import { VoiceBars } from '../../library/VoicePlayer';
import { clock } from '../../library/types';
import { useDirection } from '../../reports/direction';
import { Icon } from '../../theme/Icon';
import { IconSwap } from '../../theme/IconSwap';
import { heldDim } from '../../theme/MotionParts';
import { usePageWidth } from '../../theme/pageWidth';
import { Pressable } from '../../theme/Pressable';
import { Reveal } from '../../theme/Reveal';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography, wash } from '../../theme/tokens';
import { useVoiceDesk, type VoiceDesk, type VoiceMessage } from './ChatVoices';

/**
 * A voice message inside its bubble, in the bubble's own colours: play, the voice as bars, how long it runs, a dot on one
 * nobody listened to here, and while it is heard, how fast. A longer voice has a longer bubble. Time runs from left to right in every
 * language. One past its days is faint, and pressed it says so, with a way to ask for it again.
 */

interface Props {
  message: VoiceMessage;
  mine: boolean;
  /** Who said it. */
  name: string;
  /** Opens the message's menu. */
  onHold?: () => void;
  /** The message's other actions (answer, react, report), for a screen reader. */
  a11y?: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;
}

/** The narrowest and the widest, and the length from which one is as wide as can be. */
const LEAST_WIDE = 148;
const MOST_WIDE = 240;
const LONG_MS = 45_000;
/** What a message's row, its face and its bubble take from the page. */
const ROW = 0.86;
const AROUND = 92;

export function VoiceBody(props: Props): React.JSX.Element {
  const desk = useVoiceDesk();
  return desk?.now?.id === props.message.id ? <Heard {...props} desk={desk} on={desk.now.on} /> : <Drawn {...props} desk={desk} on={false} at={null} />;
}

/** The one being heard: the only one that follows the player's clock. */
function Heard(props: Props & { desk: VoiceDesk; on: boolean }): React.JSX.Element {
  const { currentTime } = useAudioPlayerStatus(props.desk.player);
  return <Drawn {...props} at={currentTime} />;
}

function Drawn({ message, mine, name, onHold, a11y, desk, on, at }: Props & { desk: VoiceDesk | null; on: boolean; at: number | null }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits, locale } = useI18n();
  const dir = useDirection();
  const page = usePageWidth();
  const [told, setTold] = useState(false);
  const wide = useRef(0);
  const voice = message.voice!;
  const seconds = voice.ms / 1000;
  const ink = mine ? colors.bubbleMineInk : colors.bubbleTheirsInk;
  const fill = mine ? colors.bubbleMine : colors.bubbleTheirs;
  const gone = desk?.isGone(message) ?? voice.gone === true;
  const isNew = !gone && desk?.isNew(message) === true;
  const heard = at !== null && !gone;
  const time = digits(clock(heard && at > 0 ? Math.min(at, seconds) : seconds));
  const listen = t('voice.play', { time: digits(clock(seconds)) });
  const press = (): void => (gone ? setTold((was) => !was) : desk?.toggle(message));
  const width = Math.min(LEAST_WIDE + (MOST_WIDE - LEAST_WIDE) * Math.min(1, voice.ms / LONG_MS), page * ROW - AROUND);
  return (
    <View style={{ width: told ? Math.min(MOST_WIDE, page * ROW - AROUND) : width }} testID="chat-voice">
      <View style={styles.row}>
        <Pressable
          onPress={press}
          onLongPress={onHold}
          delayLongPress={350}
          accessibilityRole="button"
          accessibilityLabel={gone ? t('chat.voice.goneShort') : on ? t('voice.pause') : isNew ? `${listen}. ${t('letters.new')}` : listen}
          {...a11y}
          testID="chat-voice-play"
          style={({ pressed }) => [styles.play, { backgroundColor: ink }, gone && styles.faint, pressed && heldDim]}
        >
          <IconSwap swapped={on} from="audio-play" to="audio-pause" size={20} color={fill} />
        </Pressable>
        <View style={[styles.voice, gone && styles.faint]}>
          <Pressable
            onPress={(e) => (heard && wide.current > 0 ? desk?.seek(message, e.nativeEvent.locationX / wide.current) : press())}
            onLongPress={onHold}
            delayLongPress={350}
            reach="none"
            {...decorative()}
            testID="chat-voice-bars"
          >
            <VoiceBars bars={voice.bars} at={heard ? at / seconds : isNew ? 1 : 0} moving={on} height={BARS} ink={ink} onWide={(w) => (wide.current = w)} />
          </Pressable>
          <View style={styles.under}>
            <Text {...decorative()} maxFontSizeMultiplier={fontScaleCap.page} style={[styles.time, { color: ink }]} testID="chat-voice-time">
              {time}
            </Text>
            {heard ? (
              <Pressable
                onPress={desk?.faster}
                accessibilityRole="button"
                accessibilityLabel={t('stories.player.speed', { rate: formatNumber(desk!.rate, locale) })}
                testID="chat-voice-speed"
                style={({ pressed }) => [styles.speed, { backgroundColor: wash(ink) }, pressed && heldDim]}
              >
                <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.time, { color: ink }]}>
                  {`${formatNumber(desk!.rate, locale)}×`}
                </Text>
              </Pressable>
            ) : isNew ? (
              <View style={[styles.dot, { backgroundColor: colors.accent }]} testID="chat-voice-new" />
            ) : null}
          </View>
        </View>
      </View>
      <Reveal open={gone && told}>
        <View style={styles.told} testID="chat-voice-gone">
          <Text style={[styles.line, dir.text, { color: ink }]}>{mine ? t('chat.voice.goneMine', { days: CHAT_VOICE_KEPT_DAYS }) : t('chat.voice.gone', { name })}</Text>
          {!mine && desk?.onAsk ? (
            <Pressable
              onPress={() => desk.onAsk?.(message)}
              accessibilityRole="button"
              testID="chat-voice-ask"
              style={({ pressed }) => [styles.ask, { flexDirection: dir.row, backgroundColor: wash(ink) }, pressed && heldDim]}
            >
              <Icon name="reply" size={18} color={ink} style={dir.flip} />
              <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.askWord, { color: ink }]}>
                {t('chat.voice.ask')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Reveal>
    </View>
  );
}

const PLAY = 40;
const BARS = 26;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  play: { width: PLAY, height: PLAY, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  voice: { flex: 1 },
  under: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  time: { fontSize: typography.sizes.text, lineHeight: 22, fontVariant: ['tabular-nums'] },
  speed: { minWidth: 48, paddingHorizontal: spacing.sm, borderRadius: radii.pill, alignItems: 'center' },
  dot: { width: 9, height: 9, borderRadius: radii.pill },
  faint: { opacity: 0.45 },
  told: { gap: spacing.sm, paddingTop: spacing.sm },
  line: { fontSize: typography.sizes.text, lineHeight: 24 },
  ask: { minHeight: 44, alignSelf: 'flex-start', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  askWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
