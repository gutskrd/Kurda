import { useCallback, useEffect, useState, type ReactNode, type Ref } from 'react';
import { Animated, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gradient } from '../theme/Gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { contrastRatio, gameEmblemGround, type CoverName } from '@kurda/shared';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useI18n } from '../i18n/I18nContext';
import { HeaderButton } from '../navigation/HeaderButton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { timing } from '../theme/animate';
import { BottomSheet } from '../theme/BottomSheet';
import { SignsOver } from '../theme/ClearGlass';
import { display } from '../theme/fonts';
import { duration } from '../theme/motion';
import { usePageSize } from '../theme/pageWidth';
import { clearOf } from '../theme/palette';
import { ScrollView } from '../theme/Scroll';
import { Text, type Text as TextNode } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { GameArt } from './GameArt';

/**
 * The page a game opens on and ends on. The game's picture fills the top of the screen on its own colour, up behind the
 * way back, and acts the game out; under it a panel holds the name, one line and the choices; and the buttons stay at the
 * foot, where a thumb rests, whatever is above them. How the game is played is behind the question mark, so the first
 * thing to do here is to play.
 *
 * The picture takes the room the panel leaves. When words are large or the phone small, the panel is scrolled over the
 * picture and the buttons stay where they are.
 */

/** The panel's corners, and how far the picture goes on behind them. */
const CORNER = radii.xl;
/** The least of a picture that shows under the bar, over a long panel: of a ground that only fills the page, and of a game's own. */
const GROUND_LEAST = 84;
const ART_LEAST = 132;
/** The most of it, on a tablet. */
const ART_MOST = 460;
/** Its share of the screen's width, so nothing in it touches the side. */
const ART_WIDE = 0.94;
/** The panel's own width on a wide screen. */
const PANEL_MOST = 560;

/** Whether the phone's own clock and signs are light over a colour. */
const lightOver = (ground: string): boolean => contrastRatio('#ffffff', ground) >= 4.5;

/** The last page's measures, so the next game's picture is the right size from its first frame. */
let lastRoom: number | null = null;

interface FrontProps {
  title: string;
  /** For the screen reader's focus, on a page that opens by itself. */
  titleRef?: Ref<TextNode>;
  /** One line under the name: what you do in it, or how it went. */
  line?: string | null;
  onBack: () => void;
  leading?: 'back' | 'close';
  /** How it is played, a step each, behind the question mark. */
  how?: readonly string[];
  /** One more button in the bar, before the question mark. */
  action?: ReactNode;
  children?: ReactNode;
  /** The buttons, the main one first. */
  foot: ReactNode;
  /** Sheets the page opens. */
  sheets?: ReactNode;
  testID?: string;
}

/** A game's first or last page, with the game's own picture. */
export function GameFront({ game, ...page }: FrontProps & { game: CoverName }): React.JSX.Element {
  return (
    <FrontPage
      {...page}
      ground={gameEmblemGround(game)}
      least={ART_LEAST}
      picture={({ width, height, top }) => {
        const size = Math.round(Math.min(width * ART_WIDE, ART_MOST, Math.max(ART_LEAST, height - top)));
        return (
          <View style={[styles.art, { top: top + Math.max(0, (height - top - size) / 2) }]}>
            <GameArt game={game} size={size} moving open />
          </View>
        );
      }}
    />
  );
}

/** Where the picture goes: the screen's width, down to behind the panel's corners, and how much of its top the bar covers. */
export interface FrontRoom {
  width: number;
  height: number;
  top: number;
}

/** The page itself, for any picture on its ground colour. */
export function FrontPage({
  ground,
  light = lightOver(ground),
  least = GROUND_LEAST,
  picture,
  title,
  titleRef,
  line,
  onBack,
  leading = 'back',
  how,
  action,
  children,
  foot,
  sheets,
  testID,
}: FrontProps & {
  ground: string;
  /** The phone's own clock is light over the picture; by the ground's colour unless told. */
  light?: boolean;
  /** The least of the picture a long panel leaves in sight. */
  least?: number;
  picture: (room: FrontRoom) => ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const { t } = useI18n();
  const window = usePageSize();
  const insets = useSafeAreaInsets();
  const { bottom } = useBarRoom(spacing.lg);
  const awake = useScreenAwake();
  const [asked, setAsked] = useState(false);

  // What the panel and the buttons leave of the page is the picture's.
  const [page, setPage] = useState(0);
  const [panel, setPanel] = useState(0);
  const [feet, setFeet] = useState(0);
  const [bar, setBar] = useState(0);
  const measure = useCallback((set: (n: number) => void) => (e: LayoutChangeEvent) => set(Math.round(e.nativeEvent.layout.height)), []);
  const measured = page > 0 && panel > 0 && feet > 0 ? Math.max(bar + least, page - panel - feet) : null;
  // A panel longer than its room fades out over the buttons, which says that it goes on.
  const long = measured !== null && page - panel - feet < measured;
  const room = measured ?? lastRoom;
  useEffect(() => {
    if (measured !== null) lastRoom = measured;
  }, [measured]);
  const shown = useAnimated(room === null ? 0 : 1);
  useEffect(() => {
    if (room !== null) timing(shown, 1, duration.base).start();
  }, [room, shown]);

  return (
    <View style={[styles.fill, { backgroundColor: ground }]} onLayout={measure(setPage)} testID={testID}>
      {awake ? <StatusBar style={light ? 'light' : 'dark'} animated /> : null}
      {room !== null ? (
        <Animated.View pointerEvents="none" style={[styles.picture, { opacity: shown }]}>
          {picture({ width: window.width, height: room + CORNER, top: insets.top + spacing.sm })}
        </Animated.View>
      ) : null}
      <SignsOver ground={light ? 'dark' : 'light'}>
        <ScreenHeader
          onBack={onBack}
          leading={leading}
          right={
            how || action ? (
              <View style={[styles.bar, { flexDirection: dir.row }]}>
                {action}
                {how ? <HeaderButton icon="question" label={t('games.party.howTitle')} onPress={() => setAsked(true)} testID="game-how" /> : null}
              </View>
            ) : undefined
          }
        />
      </SignsOver>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.scroll, { paddingTop: least }]}
        onLayout={(e) => setBar(Math.round(e.nativeEvent.layout.y))}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.panel, { backgroundColor: colors.surface }]} onLayout={measure(setPanel)}>
          <Text ref={titleRef} style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header" maxFontSizeMultiplier={fontScaleCap.heading}>
            {title}
          </Text>
          {line ? <Text style={[styles.line, { color: colors.textSecondary }]}>{line}</Text> : null}
          {children ? <View style={styles.choices}>{children}</View> : null}
        </View>
      </ScrollView>
      <View style={[styles.foot, { backgroundColor: colors.surface, paddingBottom: bottom }]} onLayout={measure(setFeet)}>
        {long ? <Gradient pointerEvents="none" colors={[clearOf(colors.surface), colors.surface]} style={styles.fade} testID="game-front-fade" /> : null}
        <View style={styles.footIn}>{foot}</View>
      </View>
      {how ? (
        <BottomSheet visible={asked} onClose={() => setAsked(false)} title={t('games.party.howTitle')} testID="game-how-sheet">
          <HowSteps steps={how} />
        </BottomSheet>
      ) : null}
      {sheets}
    </View>
  );
}

/** A game's steps, numbered when there is more than one. */
function HowSteps({ steps }: { steps: readonly string[] }): React.JSX.Element {
  const { colors } = useTheme();
  const { digits } = useI18n();
  const dir = useDirection();
  return (
    <View style={styles.steps}>
      {steps.map((step, i) => (
        <View key={step} style={[styles.step, { flexDirection: dir.row }]}>
          {steps.length > 1 ? (
            <View style={[styles.number, { backgroundColor: colors.controlTrack }]}>
              <Text style={[styles.numberText, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                {digits(String(i + 1))}
              </Text>
            </View>
          ) : null}
          <Text style={[styles.stepText, dir.text, { color: colors.textPrimary }]}>{step}</Text>
        </View>
      ))}
    </View>
  );
}

const NUMBER = 32;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  picture: { position: 'absolute', top: 0, left: 0, right: 0 },
  art: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', gap: spacing.sm },
  scroll: { flexGrow: 1, justifyContent: 'flex-end' },
  panel: {
    borderTopLeftRadius: CORNER,
    borderTopRightRadius: CORNER,
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.lg,
    gap: spacing.xs,
    alignItems: 'center',
  },
  title: { ...display(typography.sizes.title), textAlign: 'center' },
  line: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', maxWidth: PANEL_MOST },
  choices: { alignSelf: 'stretch', width: '100%', maxWidth: PANEL_MOST, marginHorizontal: 'auto', gap: spacing.ms, paddingTop: spacing.md },
  foot: { paddingHorizontal: layout.gutter, paddingTop: spacing.md, alignItems: 'center' },
  fade: { position: 'absolute', left: 0, right: 0, top: -spacing.lg, height: spacing.lg },
  footIn: { alignSelf: 'stretch', width: '100%', maxWidth: PANEL_MOST, marginHorizontal: 'auto', gap: spacing.ms },
  steps: { gap: spacing.md, paddingBottom: spacing.sm },
  step: { gap: spacing.ms, alignItems: 'center' },
  number: { width: NUMBER, height: NUMBER, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  stepText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 24 },
});
