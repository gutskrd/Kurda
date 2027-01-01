import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import Svg, { G, Path, Rect } from 'react-native-svg';
import {
  JOIN_CODE_LENGTH,
  TICKET_ART_OUTLINE,
  TICKET_ART_PERFORATION,
  TICKET_ART_STUB,
  TICKET_ART_TILES,
  parseInvite,
  typedJoinCode,
  type JoinedByCode,
  type PlayGame,
} from '@kurda/shared';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { springTo, timing, useErrorShake } from '../theme/animate';
import { ConfettiBurst } from '../theme/CelebrationParts';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { LIP, SHINE } from '../theme/Tile';
import { inkArt } from '../theme/inkArt';
import { tileTone, type TileState } from '../theme/tileTones';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { SheetSlot } from '../theme/SheetSlot';
import { useAnimated } from '../theme/useAnimated';
import { Sheet, useAnnouncer } from '../stories/ui';
import { joinByCode } from './api';
import { Face } from './CodeTicket';
import { joinCodeError } from './joinCode';
import { lobbyRoute } from './routes';
import { useOfflineLine } from '../net/saysOffline';

/**
 * Join with a code, the way into any game for someone a friend told a code to: on the Games hub, in the Stories
 * library, and where you set up a game.
 *
 * Six boxes drawn from one real text field laid over them, so paste, suggestions, input methods and Arabic-script
 * digits work as in any field; the boxes are hidden from screen readers. Input is normalised by `typedJoinCode`, and a
 * pasted old invite link opens its lobby straight away. The sixth character sends the code (Join stays for retries).
 *
 * While asking, a wave runs along the boxes; success turns them green one by one with a burst and haptic, then
 * opens the lobby; a refusal shakes them red and says why until typing resumes. Under Reduce Motion nothing moves,
 * and the lobby opens a beat after the green.
 *
 * `code` comes from an invite link: it is filled in and waits for Join, as the website's invite page does, since a
 * link alone should not put anyone in a game.
 */
export function JoinCodeSheet({ code: linked, onClose }: { code?: string; onClose: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const reduce = useReducedMotion();
  const { announce, region } = useAnnouncer();
  const shake = useErrorShake();
  const [code, setCode] = useState(() => typedJoinCode(linked ?? ''));
  const [phase, setPhase] = useState<Phase>('typing');
  const [message, setMessage] = useState<string | null>(null);
  useOfflineLine(message);
  const [focused, setFocused] = useState(false);
  // How many boxes have turned green; they turn one after another once the code is accepted.
  const [flipped, setFlipped] = useState(0);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const busy = useRef(false);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, run: () => void): void => {
    timers.current.push(setTimeout(run, ms));
  };

  const open = useCallback(
    (game: PlayGame, lobbyId: string) => {
      const route = lobbyRoute(game, lobbyId);
      onClose();
      navigation.navigate(route.name, route.params as never);
    },
    [navigation, onClose],
  );

  const joined = (to: JoinedByCode): void => {
    setPhase('success');
    haptic('correct');
    announce(t('play.join.success'));
    if (reduce) {
      setFlipped(JOIN_CODE_LENGTH);
      later(SUCCESS_REDUCED_MS, () => open(to.game, to.lobbyId));
      return;
    }
    for (let i = 0; i < JOIN_CODE_LENGTH; i++) later(i * FLIP_STAGGER_MS + FLIP_MS / 2, () => setFlipped(i + 1));
    later(SUCCESS_MS, () => open(to.game, to.lobbyId));
  };

  const submit = async (value: string): Promise<void> => {
    if (value.length !== JOIN_CODE_LENGTH || busy.current) return;
    busy.current = true;
    setPhase('joining');
    setMessage(null);
    const res = await joinByCode(client, value);
    busy.current = false;
    if (res.ok) {
      joined(res.data);
      return;
    }
    const why = joinCodeError(res.error, t);
    setPhase('error');
    setMessage(why);
    shake.run();
    announce(why);
  };

  const change = (text: string): void => {
    if (phase === 'success') return;
    // An old pasted invite link opens its lobby, as the link always did.
    const invite = parseInvite(text);
    if (invite) {
      open(invite.type, invite.id);
      return;
    }
    // Any key after a refusal counts as retyping: the red and the message clear even if the code is unchanged.
    if (phase === 'error' && text !== code) {
      setPhase('typing');
      setMessage(null);
    }
    const next = typedJoinCode(text);
    if (next === code) return;
    setCode(next);
    if (next.length === JOIN_CODE_LENGTH) void submit(next);
  };

  const done = phase === 'success';
  return (
    <Sheet
      title={t('stories.join.open')}
      onClose={onClose}
      footer={
        <ClayButton
          label={t('stories.join.button')}
          tone="primary"
          size="large"
          busy={phase === 'joining'}
          done={done}
          disabled={code.length !== JOIN_CODE_LENGTH || done}
          whyDisabled={done ? null : t('press.why.codeFirst')}
          onPress={() => void submit(code)}
        />
      }
    >
      <Text style={[styles.hint, { color: colors.textSecondary, writingDirection: rtl ? 'rtl' : 'ltr' }]}>{t('play.join.hint')}</Text>
      <Animated.View style={{ transform: [{ translateX: shake.translateX }] }}>
        <CodeBoxes code={code} phase={phase} focused={focused} flipped={flipped} />
        <TextInput
          value={code}
          onChangeText={change}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={() => void submit(code)}
          editable={!done}
          submitBehavior="submit"
          waiting={phase === 'joining'}
          // With the code filled in, the keyboard would only cover Join.
          autoFocus={!linked}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          textContentType="none"
          returnKeyType="go"
          caretHidden
          accessibilityLabel={t('stories.lobby.code')}
          accessibilityHint={t('play.join.hint')}
          testID="join-code-input"
          style={styles.field}
        />
      </Animated.View>
      {/* Announced once by the announcer, not also by a live region here. */}
      {message ? (
        <View style={[styles.message, { backgroundColor: colors.dangerFill, flexDirection: rtl ? 'row-reverse' : 'row' }]} testID="join-message">
          <Icon name="alert" size={16} color={colors.danger} grows />
          <Text style={[styles.messageText, { color: colors.danger, writingDirection: rtl ? 'rtl' : 'ltr' }]}>{message}</Text>
        </View>
      ) : null}
      {region}
    </Sheet>
  );
}

type Phase = 'typing' | 'joining' | 'error' | 'success';

/** The delay between boxes turning green, and how long each flip takes. */
export const FLIP_STAGGER_MS = 80;
export const FLIP_MS = 300;
/** From acceptance to the lobby opening: the flips, then the burst. */
export const SUCCESS_MS = 1250;
export const SUCCESS_REDUCED_MS = 450;
/** The burst starts as the last box lands. */
const BURST_DELAY_MS = (JOIN_CODE_LENGTH - 1) * FLIP_STAGGER_MS + FLIP_MS;

const BOX_GAP = 8;
const BOX_SPLIT = 14;
const BOX_MAX = 48;
const BOX_TALL = 1.18;

/** The six boxes, drawn from the field's value; screen readers read the field instead. */
function CodeBoxes({ code, phase, focused, flipped }: { code: string; phase: Phase; focused: boolean; flipped: number }): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const awake = useScreenAwake();
  const [width, setWidth] = useState(0);
  const size = width > 0 ? Math.max(36, Math.min(BOX_MAX, Math.floor((width - BOX_GAP * 4 - BOX_SPLIT) / JOIN_CODE_LENGTH))) : BOX_MAX;
  const height = Math.round(size * BOX_TALL);
  const active = focused && (phase === 'typing' || phase === 'error') ? Math.min(code.length, JOIN_CODE_LENGTH - 1) : -1;

  // A character popping into its box, from slightly small to full size on the bouncy spring.
  const pops = useRef(Array.from({ length: JOIN_CODE_LENGTH }, () => new Animated.Value(1))).current;
  const before = useRef(code);
  useEffect(() => {
    const was = before.current;
    before.current = code;
    if (reduce) return;
    for (let i = was.length; i < code.length; i++) {
      const v = pops[i]!;
      v.stopAnimation();
      v.setValue(0.55);
      springTo(v, 1, 'bouncy').start();
    }
  }, [code, reduce, pops]);

  // The wave while asking the server: a loading shimmer, the one loop the motion rules allow.
  const wave = useRef(Array.from({ length: JOIN_CODE_LENGTH }, () => new Animated.Value(0))).current;
  useEffect(() => {
    if (phase !== 'joining' || reduce || !awake) return;
    const loop = Animated.loop(
      Animated.stagger(
        70,
        wave.map((v) => Animated.sequence([timing(v, 1, 220, { easing: Easing.out(Easing.quad) }), timing(v, 0, 260, { easing: Easing.in(Easing.quad) })])),
      ),
    );
    loop.start();
    return () => {
      loop.stop();
      for (const v of wave) v.setValue(0);
    };
  }, [phase, reduce, awake, wave]);

  // A box's flip to green: over on its edge and back, the colour changing when side-on.
  const flips = useRef(Array.from({ length: JOIN_CODE_LENGTH }, () => new Animated.Value(0))).current;
  const burst = useAnimated(0);
  useEffect(() => {
    if (phase !== 'success' || reduce) return;
    const run = Animated.parallel([
      Animated.stagger(
        FLIP_STAGGER_MS,
        flips.map((v) => timing(v, 1, FLIP_MS, { easing: Easing.inOut(Easing.quad) })),
      ),
      Animated.timing(burst, { toValue: 1, duration: 820, delay: BURST_DELAY_MS, easing: Easing.linear, useNativeDriver: true }),
    ]);
    run.start();
    return () => run.stop();
  }, [phase, reduce, flips, burst]);

  // The caret in the next box, blinking; still under Reduce Motion.
  const caret = useAnimated(1);
  useEffect(() => {
    if (active < 0 || reduce || !awake) {
      caret.setValue(1);
      return;
    }
    const blink = Animated.loop(Animated.sequence([Animated.delay(450), timing(caret, 0, 90), Animated.delay(380), timing(caret, 1, 90)]));
    blink.start();
    return () => blink.stop();
  }, [active, reduce, awake, caret]);

  const stateOf = (i: number): TileState => {
    if (phase === 'success') return i < flipped ? 'right' : 'idle';
    if (phase === 'error') return 'wrong';
    return i === active ? 'picked' : 'idle';
  };

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={styles.boxesWrap}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      {/* Behind the boxes, so the flecks fly out from under them. */}
      {phase === 'success' && !reduce ? (
        <ConfettiBurst progress={burst} count={18} seed={7} colours={[colors.gold, colors.success]} reach={Math.min(150, width * 0.45)} testID="join-burst" />
      ) : null}
      <View style={[styles.boxes, { height: height + LIP }]}>
        {Array.from({ length: JOIN_CODE_LENGTH }, (_, i) => {
          const state = stateOf(i);
          const tone = tileTone(colors, state);
          const ch = code[i];
          const w = wave[i]!;
          const f = flips[i]!;
          return (
            <Animated.View
              key={i}
              testID={`code-box-${i}-${state}`}
              style={{
                width: size,
                height: height + LIP,
                marginLeft: i === 0 ? 0 : i === 3 ? BOX_SPLIT : BOX_GAP,
                transform: [
                  { perspective: 500 },
                  { translateY: w.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) },
                  { rotateX: f.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '90deg', '0deg'] }) },
                  { scale: pops[i]! },
                ],
              }}
            >
              <Face tone={tone} height={height}>
                {ch ? (
                  <Text style={[display(Math.round(size * 0.56)), styles.char, { color: tone.ink }]}>{ch}</Text>
                ) : i === active ? (
                  <Animated.View style={[styles.caret, { height: Math.round(height * 0.46), backgroundColor: tone.edge, opacity: caret }]} />
                ) : null}
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shine, { opacity: w.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] }) }]} />
              </Face>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * The entry to the sheet from the Games hub and game setup: a card with two paper tickets, one tucked behind the other,
 * a line saying what it is for, and the sheet on a tap. A guest is offered an account first, as for every way into
 * a game with people. An invite link's `code` opens the sheet with it filled in; `onCodeShown` clears it.
 */
export function JoinCodeCard({
  code,
  onCodeShown,
  style,
}: {
  code?: string;
  onCodeShown?: () => void;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const gate = useAccountGate();
  const [open, setOpen] = useState(false);
  const [linked, setLinked] = useState<string | undefined>(undefined);
  // Once per link: the caller clears the code it came with.
  const linkArrived = useEffectEvent((link: string) => {
    if (gate.require('play')) {
      setLinked(link);
      setOpen(true);
    }
    onCodeShown?.();
  });
  useEffect(() => {
    if (code) linkArrived(code);
  }, [code]);
  const title = t('stories.join.open');
  const line = t('play.join.line');
  return (
    <>
      <PressableScale
        onPress={() => {
          if (gate.require('play')) setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${line}`}
        testID="join-with-code"
        style={[styles.card, { backgroundColor: colors.surface, flexDirection: dir.row }, style]}
      >
        <TicketMotif size={60} />
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, dir.text, { color: colors.textPrimary }]}>
            {title}
          </Text>
          {/* No line limit: cut at three lines, German lost the end of the sentence. */}
          <Text style={[styles.cardLine, dir.text, { color: colors.textSecondary }]}>{line}</Text>
        </View>
        <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip} grows />
      </PressableScale>
      <SheetSlot>
        {open ? (
          <JoinCodeSheet
            code={linked}
            onClose={() => {
              setOpen(false);
              setLinked(undefined);
            }}
          />
        ) : null}
      </SheetSlot>
    </>
  );
}

/** The same way in as one line of a game's first page: a game somebody else made, whichever game it is. */
export function JoinCodeLine(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const gate = useAccountGate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PressableScale
        onPress={() => {
          if (gate.require('play')) setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={t('stories.join.open')}
        testID="join-with-code"
        style={[styles.codeLine, { flexDirection: dir.row }]}
      >
        <Icon name="ticket" size={22} color={colors.textPrimary} />
        <Text style={[styles.codeText, { color: colors.textPrimary }]}>{t('stories.join.open')}</Text>
      </PressableScale>
      <SheetSlot>{open ? <JoinCodeSheet onClose={() => setOpen(false)} /> : null}</SheetSlot>
    </>
  );
}

/**
 * Two tickets, one tucked behind the other, in the outline the website draws too: a stub, a notched tear line and
 * three tiles, cut from the games page's ink (theme/inkArt.ts) with the tiles in the card's colour, the one behind a
 * step softer. Mirrored for right-to-left readers.
 */
function TicketMotif({ size }: { size: number }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const art = inkArt(colors);
  const height = size * 0.8;
  const ticket = (fill: string, stub: string, tiles: boolean): React.JSX.Element => (
    <>
      <Path d={TICKET_ART_OUTLINE} fill={fill} />
      <Path d={TICKET_ART_STUB} fill={stub} />
      <Path d={TICKET_ART_PERFORATION} stroke={art.line} strokeWidth={1.6} strokeDasharray="2.4 2.6" strokeLinecap="round" />
      {tiles
        ? TICKET_ART_TILES.map((tile) => <Rect key={tile.x} x={tile.x} y={tile.y} width={tile.width} height={tile.height} rx={tile.r} fill={art.marks} />)
        : null}
    </>
  );
  return (
    <View style={[{ width: size, height }, dir.flip]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={height} viewBox="-6 -13 72 57.6">
        <G transform="translate(4 -3) rotate(9 29 16)">{ticket(art.stub, art.stub, false)}</G>
        <G transform="translate(-2 4) rotate(-7 29 16)">{ticket(art.body, art.stub, true)}</G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  codeLine: { minHeight: MIN_TOUCH_TARGET, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  codeText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  hint: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
  boxesWrap: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sm },
  boxes: { direction: 'ltr', flexDirection: 'row' },
  char: { writingDirection: 'ltr', textAlign: 'center', includeFontPadding: false },
  caret: { width: 3, borderRadius: radii.pill },
  shine: { backgroundColor: SHINE },
  // Over the boxes and the same size, so a tap anywhere on them focuses the field.
  field: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: MIN_TOUCH_TARGET,
    opacity: 0.02,
    color: 'transparent',
    backgroundColor: 'transparent',
    borderWidth: 0,
    // The boxes show where typing goes, so a focus ring round the row would repeat it.
    outlineWidth: 0,
    fontSize: typography.sizes.text,
  },
  message: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, paddingHorizontal: spacing.ms, paddingVertical: spacing.sm + 2 },
  messageText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 21 },

  card: {
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: MIN_TOUCH_TARGET + 28,
    borderRadius: radii.lg,
    paddingVertical: spacing.ms,
    paddingHorizontal: layout.gutter,
  },
  cardText: { flex: 1, gap: 2 },
  cardTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  cardLine: { fontSize: typography.sizes.text, lineHeight: 23 },
});
