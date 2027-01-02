import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../theme/Text';
import {
  characterName,
  hearItClipPath,
  meaningShown,
  type GameDialect,
  type HearItCheck,
  type HearItCorrection,
  type HearItHint,
  type HearItItemView,
  type HearStage,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { KurdishAnswerInput } from '../lesson/components/KurdishAnswerInput';
import { useAudio } from '../lesson/useAudio';
import { useCourseDialect } from '../learn/courseDialect';
import { fetchRecordings } from '../recording/kept';
import { useDirection } from '../reports/direction';
import { ease } from '../theme/animate';
import { Endless } from '../theme/Endless';
import { display } from '../theme/fonts';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { keyed, type Round as Wave } from '../theme/round';
import { Tile, TileButton, type TileState } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { SoloGameShell, type SoloRound } from './SoloGameShell';
import { ShowAnswer, SoloPage } from './SoloPage';
import { useAvailability, useStanding } from './learnGames';
import { HOLLOW, PAPER_SOFT, PIECE, Piece } from './pieces';
import { useReader } from './reader';

/**
 * Hear It, Find It on the phone: a card with a large play key under a voice's wave, which moves while it plays, and how
 * many replays are left. The first play starts once the recording loads, and a play that fails gives its count back.
 *
 * Then the rung's question: four tiles, or on the last rung a field. A wrong first pick is greyed out;
 * a wrong typed try marks the words where they stand. Soranî reads right to left; under Reduce Motion the bars stand
 * still. The website's games/HearIt.tsx stages the same round.
 */

type Round = SoloRound<HearItItemView, HearItHint, HearItCorrection>;

const STAGE_KEY: Record<HearStage, TranslationKey> = {
  word: 'games.hear.stage.word',
  phrase: 'games.hear.stage.phrase',
  sentence: 'games.hear.stage.sentence',
  type: 'games.hear.stage.type',
};

const WHY_KEY: Record<HearStage, TranslationKey> = {
  word: 'games.hear.why.word',
  phrase: 'games.hear.why.phrase',
  sentence: 'games.hear.why.sentence',
  type: 'games.hear.why.type',
};

/** A screen lower than this is a short one. */
const LOW = 700;

/** The wave's bars and how tall each stands at its loudest, a little out of step with the next. */
const BARS = [0.5, 0.8, 0.6, 1, 0.7, 0.9, 0.55, 0.75, 0.45];

/** A bar's way up to its peak and down again: no two neighbours keep time with each other. */
const waving = (peak: number, i: number): Wave => {
  const up = 280 + (i % 3) * 90;
  const ms = up + 300 + (i % 2) * 110;
  return keyed(ms, [{ at: 0, scaleY: 0.25 }, { at: up / ms, scaleY: peak }, { at: 1, scaleY: 0.25 }], { ease: ease.out, quick: true });
};

/**
 * One bar of the wave, moving while a voice plays (still under Reduce Motion, and while the game is not in front:
 * `awake`).
 */
function Bar({ peak, i, playing, awake, color }: { peak: number; i: number; playing: boolean; awake: boolean; color: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const round = useMemo(() => waving(peak, i), [peak, i]);
  const still = { backgroundColor: color, opacity: playing ? 0.95 : 0.45, transform: [{ scaleY: playing ? 0.6 * peak : 0.18 }] };
  return <Endless round={round} on={playing && !reduce && awake} style={[styles.bar, still]} />;
}

function Radio({ item, url, done }: { item: HearItItemView; url: string; done: boolean }): React.JSX.Element {
  const { t, locale } = useI18n();
  const dir = useDirection();
  // On a short screen the key stands beside the wave, so the answers under the card are in sight.
  const low = useWindowDimensions().height < LOW;
  const audio = useAudio(url);
  // The wave moves only while the game is the screen in front.
  const awake = useScreenAwake();
  const [plays, setPlays] = useState(0);
  const started = useRef<string | null>(null);
  const allowed = 1 + item.replays;
  const left = Math.max(0, allowed - plays);
  const can = done || plays < allowed;

  // The clip plays once it has loaded, the first time only.
  useEffect(() => {
    if (audio.source !== url || started.current === url) return;
    started.current = url;
    setPlays(1);
    audio.play();
  }, [audio, url]);
  // A play that never sounded is not counted as one of the player's plays.
  useEffect(() => {
    if (audio.error) setPlays((n) => Math.max(0, n - 1));
  }, [audio.error]);

  const listen = (): void => {
    if (!can) return;
    if (!done) setPlays((n) => n + 1);
    audio.play();
  };

  return (
    <Piece radius={radii.xl} lip={6} faceStyle={[styles.radio, low && styles.radioLow]}>
      {item.speaker || item.newVoice ? (
        <View style={[styles.top, { flexDirection: dir.row }]}>
          {item.speaker ? <Text style={[styles.tag, { backgroundColor: HOLLOW, color: PIECE.cream.ink }]}>{t('games.hear.speaker', { name: characterName(item.speaker, locale) })}</Text> : null}
          {item.newVoice ? <Text style={[styles.tag, { backgroundColor: PIECE.gold.face, color: PIECE.gold.ink }]}>{t('games.hear.newVoice')}</Text> : null}
        </View>
      ) : null}
      <View style={[styles.dial, low && styles.dialLow]}>
        <View style={[styles.wave, low && styles.waveLow]} aria-hidden>
          {BARS.map((peak, i) => (
            <Bar key={i} peak={peak} i={i} playing={audio.playing} awake={awake} color={PIECE.green.face} />
          ))}
        </View>
        <PressableScale
          onPress={listen}
          disabled={!can}
          accessibilityRole="button"
          accessibilityLabel={plays === 0 ? t('games.hear.play') : t('games.hear.replay')}
          accessibilityState={{ disabled: !can }}
          style={[styles.play, low && styles.playLow, can ? { backgroundColor: PIECE.green.face, borderBottomColor: PIECE.green.lip } : { backgroundColor: HOLLOW, borderBottomColor: PIECE.cream.lip }]}
        >
          <Icon name="audio-play" size={34} color={can ? PIECE.green.ink : PAPER_SOFT} />
        </PressableScale>
      </View>
      <Text style={[styles.countText, { color: audio.error ? PIECE.red.face : PAPER_SOFT }]} accessibilityLiveRegion="polite">
        {audio.error ? t('games.hear.cantPlay') : done ? t('games.hear.free') : left > 0 ? t('games.hear.replaysLeft', { n: formatNumber(Math.min(left, item.replays), locale) }) : t('games.hear.noReplays')}
      </Text>
    </Piece>
  );
}

function HearBoard({ round, dialect }: { round: Round; dialect: GameDialect }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const reads = { writingDirection: dir.rtl ? 'rtl' : 'ltr' } as const;
  const { sessionId, item, items, checks, result, busy, submit } = round;
  const rtl = dialect === 'ckb';
  // A recording by its own address where the phone knows it, which it may keep from a lesson; else by the round's handle.
  const voices = useMemo(
    () => items.map((it) => (checks?.[it.index] as HearItCheck | undefined)?.audio ?? `${client.baseUrl}${hearItClipPath(sessionId, it.clip)}`),
    [items, checks, client, sessionId],
  );
  const url = voices[item.index]!;
  // They come while the first is answered, so each starts at once and a lost connection takes none away.
  useEffect(() => {
    let going = true;
    if (checks) void fetchRecordings(voices, () => going);
    return () => {
      going = false;
    };
  }, [voices, checks]);
  const [picked, setPicked] = useState<number | null>(null);
  const [struck, setStruck] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [tried, setTried] = useState<string | null>(null);
  const done = result?.done === true;
  const locked = done || busy;
  const correction = done ? result?.correction : null;

  useEffect(() => {
    setPicked(null);
    setStruck([]);
    setTyped('');
    setTried(null);
  }, [item.index]);

  useEffect(() => {
    if (!result || result.done || result.correct) return;
    const s = result.hint?.struck;
    if (typeof s === 'number') {
      setStruck((was) => (was.includes(s) ? was : [...was, s]));
      setPicked(null);
    }
  }, [result]);

  const choose = (i: number): void => {
    if (locked || struck.includes(i)) return;
    setPicked(i);
    void submit({ choice: i });
  };

  const choices: Array<{ text: string; kurdish: boolean }> | null = item.options
    ? item.options.map((o) => ({ text: o, kurdish: true }))
    : item.meanings
      ? item.meanings.map((m) => ({ text: meaningShown(m, reader) ?? '', kurdish: false }))
      : null;
  const marks = !done && result && !result.correct ? result.hint?.right : null;
  const verdict: 'right' | 'wrong' | null = result && !result.shown ? (result.correct ? 'right' : result.done ? 'wrong' : null) : null;
  const meaning = correction ? meaningShown(correction.meanings, reader) : null;

  return (
    <SoloPage
      foot={
        choices ? (
          <ShowAnswer busy={busy} />
        ) : (
          <>
            <KurdishAnswerInput
              key={item.index}
              text={typed}
              onChangeText={setTyped}
              dialect={rtl ? 'sorani' : 'kurmanci'}
              disabled={locked}
              placeholder={t('games.hear.typeLabel')}
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel={t('games.hear.typeLabel')}
              verdict={verdict}
              style={[styles.input, { color: colors.textPrimary, borderColor: colors.controlTrack }]}
            />
            <ShowAnswer busy={busy} />
            <TileButton
              label={result && !result.correct ? t('games.solo.tryAgain') : t('games.solo.check')}
              onPress={() => {
                const text = typed.trim();
                if (!text || tried === text) return;
                setTried(text);
                void submit({ text });
              }}
              busy={busy}
              disabled={locked || typed.trim() === '' || tried === typed.trim()}
            />
          </>
        )
      }
    >
      <Text style={[styles.asks, reads, { color: colors.textPrimary }]} accessibilityRole="header">{t(STAGE_KEY[item.stage])}</Text>
      <View style={styles.stage}>
        <Radio item={item} url={url} done={done} />
      </View>

      {!done && result && !result.correct && typeof result.hint?.struck !== 'number' ? (
        <Text style={[styles.hint, reads, { color: colors.textPrimary }]}>{t('games.hear.hintTyped')}</Text>
      ) : null}
      {marks && marks.length > 0 ? (
        // One mark per typed word, running the way the words run.
        <View style={[styles.marks, { flexDirection: rtl ? 'row-reverse' : 'row' }]} accessibilityLabel={t('games.hear.hintTyped')}>
          {marks.map((ok, i) => (
            <View
              key={i}
              accessible
              accessibilityLabel={ok ? t('games.solo.right') : t('games.hear.notThis')}
              style={[styles.mark, { backgroundColor: ok ? colors.successFill : colors.dangerFill }]}
            >
              <Icon name={ok ? 'check' : 'close'} size={14} color={ok ? colors.success : colors.danger} />
            </View>
          ))}
        </View>
      ) : null}

      {correction ? (
        <Piece radius={radii.lg} faceStyle={styles.said}>
          <Text style={[styles.saidText, rtl ? styles.rtl : null]} accessibilityLanguage={rtl ? 'ckb' : 'ku'} accessibilityLabel={`${t('games.hear.said')}: ${correction.text}`}>
            {correction.text}
          </Text>
          {meaning ? <Text style={[styles.saidMeaning, reads]}>{meaning}</Text> : null}
          {correction.verdict === 'typo' ? <Text style={[styles.saidMeaning, reads]}>{t('games.hear.typo')}</Text> : null}
        </Piece>
      ) : null}
      {choices ? (
        <View style={styles.choices} accessibilityLabel={t('games.hear.options')} testID="hear-choices">
          {choices.map((c, i) => {
            const right = correction?.choice === i;
            // Once it is over only what was said and what was picked are left, so all of it fits.
            if (done && !right && picked !== i) return null;
            const state: TileState = done ? (right ? 'right' : picked === i ? 'wrong' : 'disabled') : struck.includes(i) ? 'spent' : picked === i ? 'picked' : 'idle';
            return (
              <Tile
                key={i}
                label={c.text}
                state={state}
                disabled={locked || struck.includes(i)}
                onPress={() => choose(i)}
                accessibilityLabel={struck.includes(i) && !done ? `${c.text}, ${t('games.hear.struck')}` : c.text}
                textStyle={[c.kurdish && rtl ? styles.rtl : null, struck.includes(i) && !done ? styles.struck : null]}
              />
            );
          })}
        </View>
      ) : null}
    </SoloPage>
  );
}

export function HearItScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dialect = useCourseDialect();
  const { availability, failed, reload } = useAvailability(dialect);
  const standing = useStanding('hear-it', dialect);
  const game = availability?.games.find((g) => g.id === 'hear-it');
  const difficulties = availability ? (game?.difficulties ?? []) : null;
  return (
    <SoloGameShell<HearItItemView, HearItHint, HearItCorrection>
      game="hear-it"
      dialect={dialect}
      title={t('games.hear.name')}
      blurb={t('games.hear.intro')}
      line={t('learn.tools.hearHint')}
      difficulties={difficulties}
      unread={failed && !availability ? reload : undefined}
      standing={standing}
      renderRound={(round) => <HearBoard round={round} dialect={dialect} />}
      explain={(why) => (why in WHY_KEY ? t(WHY_KEY[why as HearStage]) : null)}
      onExit={onExit}
      tone={colors.success}
    />
  );
}

const styles = StyleSheet.create({
  struck: { textDecorationLine: 'line-through' },
  // The radio stands in the middle of what the answers leave.
  stage: { flexGrow: 1, justifyContent: 'center' },
  asks: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  radio: { alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  top: { alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: spacing.sm },
  tag: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, borderRadius: radii.pill, paddingHorizontal: spacing.ms, paddingVertical: 2, overflow: 'hidden' },
  radioLow: { padding: spacing.md, gap: spacing.sm },
  dial: { alignItems: 'center', gap: spacing.md },
  dialLow: { flexDirection: 'row-reverse' },
  waveLow: { columnGap: spacing.sm },
  playLow: { width: 72, height: 72 },
  play: { width: 88, height: 88, borderRadius: radii.pill, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' },
  // A sound reads left to right in every language.
  wave: { flexDirection: 'row', height: 72, alignItems: 'center', columnGap: spacing.ms },
  bar: { width: 8, height: 72, borderRadius: radii.pill },
  countText: { fontSize: typography.sizes.text, textAlign: 'center' },
  choices: { gap: spacing.sm },
  input: { borderWidth: 1, borderRadius: radii.md, minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.md, fontSize: typography.sizes.text },
  marks: { flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  mark: { width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: typography.sizes.text, textAlign: 'center' },
  said: { alignItems: 'center', padding: spacing.md, gap: spacing.xs },
  saidText: { ...display(typography.sizes.title), color: PIECE.cream.ink, textAlign: 'center' },
  saidMeaning: { fontSize: typography.sizes.text, color: PAPER_SOFT, textAlign: 'center' },
  rtl: { writingDirection: 'rtl' },
});
