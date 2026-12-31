import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import {
  ACCENT,
  COLOURING_SHEET,
  GAME_DIFFICULTIES,
  dealColouring,
  gameGroundTones,
  glossIn,
  onlyHeard,
  picturesAt,
  wordIn,
  type ColouringPicture,
  type ColouringRound,
  type GameDifficulty,
  type PaintId,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { PlayButton, scriptLanguage, scriptText } from '../alphabet/parts';
import { useClipPlayer, type ClipPlayer } from '../alphabet/useClipPlayer';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { RoundNote, RoundPlayed, useDailyRound, type DailyRound } from '../games/dailyRound';
import { GameFront, FrontPage } from '../games/GameFront';
import { GameGround } from '../games/GameGround';
import { Hand } from '../games/GamePage';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { useCourseDialect } from '../learn/courseDialect';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useRoundUnderWay } from '../play/roundUnderWay';
import { useDirection } from '../reports/direction';
import { ClayButton, Segmented } from '../theme/glass';
import { display } from '../theme/fonts';
import { Icon } from '../theme/Icon';
import { Pop, PressableScale, Rise } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { useWordsAudio, type WordsAudio } from '../words/audio';
import { Pot, Pots } from './Pots';
import { Sheet, type Poured } from './Sheet';
import { paintWord, saidIn } from './paints';

/**
 * Rengok, the colouring game. A part of a drawing asks for a colour by its Kurdish name, written and said; the player
 * tips a pot over it and the next part asks. Any part can be taken up again until the whole picture is painted and
 * checked. What was wrong is painted once more, and then shown.
 */

const LEVEL: Record<GameDifficulty, TranslationKey> = { beginner: 'games.difficulty.easy', intermediate: 'games.difficulty.medium', advanced: 'games.difficulty.hard' };
/** The next part asks once the paint has run most of the way into the last. */
const NEXT_MS = 420;
/** The room the header's buttons take on the last page. */
const HEADER = 56;
/** The line round the part whose colour is asked for. */
const ASKING = '#1c7f86';
const MARK = 32;
const MARK_STEP_MS = 90;

type Paints = Record<string, Poured>;

interface Round extends ColouringRound {
  picture: ColouringPicture;
  n: number;
}

const bare = (round: Round): Paints => Object.fromEntries(Object.entries(round.painted).map(([part, paint]) => [part, { paint: paint!, from: null }]));

export function ColouringScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const audio = useWordsAudio(client);
  const player = useClipPlayer();
  const daily = useDailyRound('colouring');
  const [difficulty, setDifficulty] = useState<GameDifficulty>('beginner');
  const [round, setRound] = useState<Round | null>(null);
  const [end, setEnd] = useState<{ first: number; paints: Paints } | null>(null);
  // Every picture of the level once before any comes back, from a place of the player's own.
  const [start] = useState(() => Math.floor(Math.random() * 100));
  useRoundUnderWay(round !== null && end === null);
  // The picture is the day's round once it was checked. Without a connection it is simply not counted.
  const painted = (): void => {
    void client.post('/games/colouring/finished', {}).then((res) => {
      if (!res.ok) daily.refused(res.error);
      daily.dealt();
    });
  };
  const deal = (): void => {
    const n = (round?.n ?? 0) + 1;
    const pictures = picturesAt(difficulty);
    const picture = pictures[(start + n) % pictures.length]!;
    setEnd(null);
    setRound({ ...dealColouring(picture, difficulty, `${Date.now()}`), picture, n });
  };

  if (!round) {
    return (
      <GameFront
        game="colouring"
        title={t('games.colouring.name')}
        line={t('games.card.colouring')}
        how={[t('games.colouring.how.asks'), t('games.colouring.how.pour'), t('games.colouring.how.check')]}
        onBack={onExit}
        testID="game-front"
        foot={daily.spent ? null : <TileButton label={t('games.solo.start')} onPress={deal} testID="colouring-start" />}
      >
        {daily.spent ? (
          <RoundPlayed round={daily} />
        ) : (
          <>
            <Segmented<GameDifficulty> options={GAME_DIFFICULTIES} value={difficulty} onChange={setDifficulty} labelOf={(d) => t(LEVEL[d])} groupLabel={t('games.solo.difficulty')} />
            <RoundNote round={daily} />
          </>
        )}
      </GameFront>
    );
  }
  if (end) return <Finished round={round} end={end} daily={daily} audio={audio} player={player} onNew={deal} onExit={onExit} />;
  return <Painting key={round.n} round={round} heardOnly={onlyHeard(difficulty)} audio={audio} player={player} onPainted={painted} onDone={setEnd} onExit={onExit} />;
}

function Painting({ round, heardOnly, audio, player, onPainted, onDone, onExit }: {
  round: Round;
  heardOnly: boolean;
  audio: WordsAudio;
  player: ClipPlayer;
  /** Checked for the first time. */
  onPainted: () => void;
  onDone: (end: { first: number; paints: Paints }) => void;
  onExit: () => void;
}): React.JSX.Element {
  const { picture, asks, pots } = round;
  const { t, locale } = useI18n();
  const dialect = useCourseDialect();
  const { bottom } = useBarRoom(spacing.md);
  const asking = useMemo(() => ({ wash: gameGroundTones('colouring', 'light').base, ink: ASKING }), []);
  const width = usePageWidth();
  const [paints, setPaints] = useState<Paints>(() => bare(round));
  const [here, setHere] = useState<string | null>(asks[0]?.part ?? null);
  // What the last look said: each part's colour then, right or not. Null while painting.
  const [told, setTold] = useState<ReadonlyMap<string, boolean> | null>(null);
  const [looks, setLooks] = useState(0);
  const [first, setFirst] = useState(0);
  const [shown, setShown] = useState(!heardOnly);
  const right = useRef<ReadonlySet<string>>(new Set());
  const asked = asks.find((a) => a.part === here) ?? null;
  const wordOf = (paint: PaintId): string => wordIn(paintWord(paint), dialect);
  const srcOf = (paint: PaintId): string | null => saidIn(audio, paint, dialect);
  const left = asks.filter((a) => !paints[a.part]).length;

  const say = useEffectEvent((paint: PaintId) => {
    const n = formatNumber(asks.findIndex((a) => a.part === here) + 1, locale);
    AccessibilityInfo.announceForAccessibility(`${t('games.colouring.part', { n, total: formatNumber(asks.length, locale) })}. ${wordOf(paint)}`);
    const src = srcOf(paint);
    if (src) player.play(src);
  });
  const askedFor = told ? null : (asked?.paint ?? null);
  // The recordings can come in after the first part is up: it is said then.
  const voice = askedFor && srcOf(askedFor);
  const opened = useRef(false);
  useEffect(() => {
    if (!askedFor) return;
    const wait = setTimeout(() => say(askedFor), opened.current ? NEXT_MS : 250);
    opened.current = true;
    return () => clearTimeout(wait);
  }, [askedFor, here, voice]);

  const pour = (paint: PaintId): void => {
    if (!here || told) return;
    const at = picture.parts.find((p) => p.id === here)!.at;
    playSound('paint');
    const next = { ...paints, [here]: { paint, from: at } };
    setPaints(next);
    const order = [...asks.slice(asks.findIndex((a) => a.part === here) + 1), ...asks];
    const open = order.find((a) => !next[a.part]);
    // With the last one painted nothing is asked any more; a part tapped then can still be changed.
    setHere(open?.part ?? null);
    setShown(!heardOnly);
  };
  const take = useCallback(
    (part: string) => {
      if (told || right.current.has(part) || !asks.some((a) => a.part === part)) return;
      setHere(part);
    },
    [told, asks],
  );
  const look = (): void => {
    const marks = new Map(asks.filter((a) => !right.current.has(a.part)).map((a) => [a.part, paints[a.part]?.paint === a.paint]));
    const good = [...marks.values()].filter(Boolean).length;
    if (looks === 0) {
      setFirst(good);
      onPainted();
    }
    right.current = new Set([...right.current, ...[...marks].filter(([, ok]) => ok).map(([part]) => part)]);
    setTold(marks);
    setLooks(looks + 1);
    setHere(null);
    haptic(good === marks.size ? 'correct' : 'wrong');
    playSound(good === marks.size ? 'complete' : 'round');
  };
  const wrong = told ? asks.filter((a) => told.get(a.part) === false) : [];
  const again = (): void => {
    const next = { ...paints };
    for (const { part } of wrong) delete next[part];
    setPaints(next);
    setTold(null);
    setHere(wrong[0]!.part);
  };
  const finish = (): void => {
    onDone({ first, paints: { ...paints, ...Object.fromEntries(asks.map(({ part, paint }) => [part, { paint, from: null }])) } });
  };

  // Both are measured while painting, so that the sheet keeps its size and its place when the pots go.
  const [foot, setFoot] = useState(0);
  const [room, setRoom] = useState(0);
  const measure = (e: LayoutChangeEvent): void => {
    if (!told) setRoom(e.nativeEvent.layout.height);
  };
  const sheet = Math.floor(Math.min(width - 2 * layout.gutter, layout.column, ((room - spacing.md) * COLOURING_SHEET.width) / COLOURING_SHEET.height));
  const scale = sheet / COLOURING_SHEET.width;

  return (
    <GameGround game="colouring">
      <ScreenHeader title={wordIn({ ...picture.name, ckbLatin: '' }, dialect)} onBack={onExit} leading="close" backLabel={t('games.solo.exit')} />
      <View style={styles.room} onLayout={measure}>
        {sheet > 0 ? (
          <Pop when={!!told && wrong.length === 0}>
            <Sheet picture={picture} paints={paints} here={here} asked={asking} finished={!!told && wrong.length === 0} width={sheet} onPart={take}>
              {told
                ? asks.flatMap(({ part }, i) => {
                    const ok = told.get(part);
                    const at = picture.parts.find((p) => p.id === part)!.at;
                    return ok === undefined ? [] : [<Mark key={part} ok={ok} delay={i * MARK_STEP_MS} x={at[0] * scale} y={at[1] * scale} />];
                  })
                : null}
            </Sheet>
          </Pop>
        ) : null}
      </View>
      <Hand bottom={bottom}>
        {told ? (
          <View style={[styles.foot, { minHeight: foot }]}>
            <Told good={told.size - wrong.length} total={told.size} />
            {wrong.length > 0 && looks === 1 ? (
              <TileButton label={t('games.colouring.again')} onPress={again} testID="colouring-again" />
            ) : (
              <TileButton label={t('games.solo.seeResults')} onPress={finish} testID="colouring-finish" />
            )}
          </View>
        ) : (
          <View style={styles.foot} onLayout={(e) => setFoot(e.nativeEvent.layout.height)}>
            {asked ? (
              <Asks
                word={wordOf(asked.paint)}
                dialect={dialect}
                src={srcOf(asked.paint)}
                shown={shown || !srcOf(asked.paint) || !player.supported}
                onShow={() => setShown(true)}
                player={player}
                done={asks.length - left}
                total={asks.length}
              />
            ) : (
              <Full total={asks.length} />
            )}
            <Pots pots={pots} width={Math.min(width - 2 * layout.gutter, layout.column)} nameOf={(p) => glossIn(paintWord(p), locale)} onPot={pour} />
            <TileButton label={t('games.solo.check')} onPress={look} disabled={left > 0} testID="colouring-check" />
          </View>
        )}
      </Hand>
    </GameGround>
  );
}

/** The colour asked for: its name, a button that says it, and how many parts are painted. */
function Asks({ word, dialect, src, shown, onShow, player, done, total }: {
  word: string;
  dialect: 'kmr' | 'ckb';
  src: string | null;
  shown: boolean;
  onShow: () => void;
  player: ClipPlayer;
  done: number;
  total: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.asks, { flexDirection: dir.row }]}>
      <PlayButton src={src} label={t('alphabet.listen')} player={player} size="large" />
      {shown ? (
        <Text
          style={[styles.word, scriptText(dialect), { color: colors.textPrimary }]}
          accessibilityLanguage={scriptLanguage(dialect)}
          maxFontSizeMultiplier={fontScaleCap.heading}
          testID="colouring-word"
        >
          {word}
        </Text>
      ) : (
        <PressableScale onPress={onShow} accessibilityRole="button" testID="colouring-show" style={[styles.show, { backgroundColor: colors.controlTrack }]}>
          <Text style={[styles.showText, { color: colors.textPrimary }]}>{t('games.colouring.write')}</Text>
        </PressableScale>
      )}
      <Text style={[styles.count, { color: colors.textSecondary }]} accessibilityLabel={t('games.colouring.part', { n: formatNumber(done, locale), total: formatNumber(total, locale) })}>
        {`\u2066${formatNumber(done, locale)} / ${formatNumber(total, locale)}\u2069`}
      </Text>
    </View>
  );
}

/** Everything is painted: the row the words stood in keeps its place. */
function Full({ total }: { total: number }): React.JSX.Element {
  const { locale } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={[styles.asks, styles.full]}>
      <Text style={[styles.word, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.heading}>
        {`\u2066${formatNumber(total, locale)} / ${formatNumber(total, locale)}\u2069`}
      </Text>
    </View>
  );
}

function Mark({ ok, delay, x, y }: { ok: boolean; delay: number; x: number; y: number }): React.JSX.Element {
  return (
    <View pointerEvents="none" style={[styles.mark, { left: x - MARK / 2, top: y - MARK / 2 }]}>
      <Rise delay={delay} style={[styles.disc, { backgroundColor: ok ? ACCENT.light.fill : '#b3402f' }]}>
        <Icon name={ok ? 'check' : 'close'} size={18} color="#ffffff" />
      </Rise>
    </View>
  );
}

function Told({ good, total }: { good: number; total: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  return (
    <View style={styles.toldRoom}>
      <Text style={[styles.told, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" maxFontSizeMultiplier={fontScaleCap.heading}>
        {t('games.solo.results.score', { correct: formatNumber(good, locale), total: formatNumber(total, locale) })}
      </Text>
    </View>
  );
}

function Finished({ round, end, daily, audio, player, onNew, onExit }: {
  round: Round;
  end: { first: number; paints: Paints };
  daily: DailyRound;
  audio: WordsAudio;
  player: ClipPlayer;
  onNew: () => void;
  onExit: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors, scheme } = useTheme();
  const dir = useDirection();
  const dialect = useCourseDialect();
  const used = [...new Set(round.asks.map((a) => a.paint))];
  const all = end.first === round.asks.length;
  useEffect(() => {
    if (all) haptic('celebrate');
  }, [all]);
  return (
    <FrontPage
      ground={gameGroundTones('colouring', scheme).base}
      least={150}
      picture={({ width, height, top }) => {
        // Under the header, or between its buttons where that leaves it larger. The page's own sheet lies over the foot.
        const free = height - radii.xl;
        const across = (room: number): number => ((room - spacing.md) * COLOURING_SHEET.width) / COLOURING_SHEET.height;
        const under = Math.min(width - 2 * spacing.xl, across(free - top - HEADER));
        const beside = Math.min(width - 2 * (layout.gutter + HEADER), across(free - top));
        const size = Math.max(under, beside);
        const from = top + (under >= beside ? HEADER : 0);
        return (
          <View style={{ paddingTop: from + Math.max(0, (free - from - (size * COLOURING_SHEET.height) / COLOURING_SHEET.width) / 2) }}>
            <Sheet picture={round.picture} paints={end.paints} finished width={size} />
          </View>
        );
      }}
      title={wordIn({ ...round.picture.name, ckbLatin: '' }, dialect)}
      line={t('games.solo.results.score', { correct: formatNumber(end.first, locale), total: formatNumber(round.asks.length, locale) })}
      onBack={onExit}
      leading="close"
      testID="colouring-end"
      foot={
        <>
          {daily.spent ? <RoundPlayed round={daily} small /> : <TileButton label={t('games.colouring.new')} onPress={onNew} testID="colouring-new" />}
          <ClayButton label={t('games.solo.backToGames')} onPress={onExit} tone="neutral" size="large" />
        </>
      }
    >
      <View style={[styles.words, { flexDirection: dir.row }]}>
        {used.map((paint) => {
          const src = saidIn(audio, paint, dialect);
          return (
            <PressableScale
              key={paint}
              onPress={() => src && player.play(src)}
              accessibilityRole="button"
              accessibilityLabel={wordIn(paintWord(paint), dialect)}
              style={[styles.learnt, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}
            >
              <Pot paint={paint} size={26} />
              <Text style={[styles.learntText, scriptText(dialect), { color: colors.textPrimary }]} accessibilityLanguage={scriptLanguage(dialect)}>
                {wordIn(paintWord(paint), dialect)}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </FrontPage>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  asks: { alignItems: 'center', gap: spacing.ms, minHeight: 52 },
  foot: { gap: spacing.ms },
  // The button below it stays where Check stood.
  toldRoom: { flexGrow: 1, justifyContent: 'center' },
  full: { flexDirection: 'row' },
  word: { flex: 1, textAlign: 'center', ...display(typography.sizes.title) },
  show: { flex: 1, minHeight: 48, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  showText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  // As wide as the speaker, so that the word stands in the middle.
  count: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'], minWidth: 52, textAlign: 'center' },
  mark: { position: 'absolute', width: MARK, height: MARK },
  disc: { width: MARK, height: MARK, borderRadius: radii.pill, borderWidth: 2.5, borderColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  told: { ...display(typography.sizes.title), textAlign: 'center' },
  words: { flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  learnt: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 48, paddingHorizontal: spacing.ms, borderRadius: radii.md },
  learntText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
