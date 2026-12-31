import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { useRoundUnderWay } from '../play/roundUnderWay';
import { Text } from '../theme/Text';
import {
  PROVERB_ROUND_MODES,
  originalLocale,
  type GameDialect,
  type ProverbRoundCorrection,
  type ProverbRoundHint,
  type ProverbRoundItemView,
  type ProverbRoundMode,
  type SoloResults,
} from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { feelVerdict } from '../feedback/verdict';
import { GameFront } from '../games/GameFront';
import { nextOpen } from '../games/SoloGameShell';
import { GameGround } from '../games/GameGround';
import { PIECE, Piece } from '../games/pieces';
import { RoundMarks } from '../games/RoundMarks';
import { ShowAnswer, SoloFrameScope, SoloPage, SoloProgress, marksOf, type Verdict } from '../games/SoloPage';
import { playRound, stateAfter, type SoloPlay } from '../games/soloPlay';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useDirection } from '../reports/direction';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Tile, TileButton, type TileState } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { getProverbRound, openProverbRound, startProverbRound, type ProverbRoundResult, type ProverbRoundView } from './api';
import { centred, kurdishIn, textIn } from './labels';
import { useOfflineLine } from '../net/saysOffline';

const MODE_KEY: Record<ProverbRoundMode, { name: TranslationKey; line: TranslationKey; ask: TranslationKey }> = {
  meaning: { name: 'lore.round.meaning', line: 'lore.round.meaningLine', ask: 'lore.round.askMeaning' },
  situation: { name: 'lore.round.situation', line: 'lore.round.situationLine', ask: 'lore.round.askSituation' },
  complete: { name: 'lore.round.mode.complete', line: 'lore.round.mode.completeLine', ask: 'lore.round.ask.complete' },
};

type Phase = 'intro' | 'round' | 'results';

/**
 * A short round on the proverbs, run like the games played alone (games/SoloGameShell): a start choosing what a proverb
 * means or which fits a little scene, and any unfinished round to resume; five items of three choices with a second
 * try, each followed by the proverb with its meaning and a way to its page; and results that say exactly what happened.
 *
 * The round is the server's, made and counted there; its tries are judged on this phone (games/soloPlay). It pays no XP, as no game played alone does, and says so
 * in the games' quiet line; at least half right on the first try counts for the streak. The choices are in one language
 * for the whole round (the reader's when enough proverbs are translated, else English); the proverbs stay in their
 * Kurdish.
 */
export function ProverbRoundScreen({ dialect, mode: asked, onExit }: { dialect: GameDialect; mode?: ProverbRoundMode; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const num = (n: number): string => formatNumber(n, locale);
  const [phase, setPhase] = useState<Phase>('intro');
  useRoundUnderWay(phase === 'round');
  const [mode, setMode] = useState<ProverbRoundMode>(asked ?? 'meaning');
  const [open, setOpen] = useState<string | null>(null);
  const [session, setSession] = useState<ProverbRoundView | null>(null);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<ProverbRoundResult | null>(null);
  const [results, setResults] = useState<SoloResults | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [struck, setStruck] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);
  const play = useRef<SoloPlay<ProverbRoundItemView, ProverbRoundHint, ProverbRoundCorrection> | null>(null);
  useEffect(() => () => play.current?.leave(), []);

  // The round of this kind left unfinished, offered first.
  useEffect(() => {
    let live = true;
    setOpen(null);
    void openProverbRound(client, dialect, mode).then((res) => {
      if (live && res.ok) setOpen(res.data.id);
    });
    return () => {
      live = false;
    };
  }, [client, dialect, mode]);

  const fail = useCallback(
    (e: ApiError) => {
      if (e.code === 'GAME_SESSION_EXPIRED') {
        setError(t('games.solo.expired'));
        setSession(null);
        setPhase('intro');
      } else if (e.code === 'NOT_ENOUGH_CONTENT') setError(t('lore.round.notEnough'));
      else setError(describeError(e, t));
    },
    [t],
  );

  const begin = async (sent: ProverbRoundView): Promise<boolean> => {
    const { view, play: round } = await playRound<ProverbRoundItemView, ProverbRoundHint, ProverbRoundCorrection, ProverbRoundView>(client, '/proverbs/rounds', sent);
    play.current = round;
    setSession(view);
    setIndex(nextOpen(view.states));
    setResult(null);
    setResults(null);
    setPicked(null);
    setStruck([]);
    setError(null);
    setPhase('round');
    return nextOpen(view.states) < view.items.length;
  };

  const finish = async (): Promise<void> => {
    if (!play.current) return;
    setBusy(true);
    setError(null);
    const res = await play.current.finish();
    setBusy(false);
    if (!res.ok) return fail(res.error);
    setResults(res.data);
    setOpen(null);
    setPhase('results');
    if (res.data.learningCounted) haptic('celebrate');
    playSound('round');
  };

  const start = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await startProverbRound(client, dialect, mode);
    if (res.ok) await begin(res.data);
    setBusy(false);
    if (!res.ok) fail(res.error);
  };

  const resume = async (): Promise<void> => {
    if (!open || busy) return;
    setBusy(true);
    const res = await getProverbRound(client, open);
    const more = !res.ok || res.data.expired || (await begin(res.data));
    setBusy(false);
    if (!res.ok) return fail(res.error);
    if (res.data.expired) return fail({ kind: 'client', status: 410, message: '', code: 'GAME_SESSION_EXPIRED' });
    if (!more) await finish();
  };

  const submit = async (answer: unknown): Promise<void> => {
    if (!session || !play.current || busy || result?.done) return;
    setBusy(true);
    const res = await play.current.answer(index, answer, session.states[index]!.attempts + 1);
    setBusy(false);
    if (!res.ok) {
      setPicked(null);
      return fail(res.error);
    }
    const r = res.data;
    setError(null);
    setResult(r);
    if (!r.shown) feelVerdict(r.correct);
    if (!r.correct && !r.done && typeof r.hint?.struck === 'number') {
      const s = r.hint.struck;
      setStruck((was) => (was.includes(s) ? was : [...was, s]));
      setPicked(null);
    }
    setSession((s) => (s ? { ...s, states: s.states.map((st) => (st.index === index ? stateAfter(r) : st)) } : s));
  };

  const choose = (choice: number): void => {
    if (busy || struck.includes(choice) || result?.done) return;
    setPicked(choice);
    void submit({ choice });
  };

  const next = (): void => {
    if (!session) return;
    const at = nextOpen(session.states);
    if (at >= session.items.length) {
      void finish();
      return;
    }
    setIndex(at);
    setResult(null);
    setPicked(null);
    setStruck([]);
  };

  const wrong = error ? <Text style={[styles.quiet, { color: colors.danger }]}>{error}</Text> : null;
  const quiet = [styles.quiet, { color: colors.textSecondary }];
  if (phase === 'results' && results && session) {
    return (
      <GameFront
        game="proverbs"
        title={t('games.solo.results.score', { correct: num(results.correct), total: num(results.total) })}
        line={results.firstTry < results.correct ? t('games.solo.results.firstTry', { n: num(results.firstTry) }) : null}
        onBack={onExit}
        leading="close"
        testID="game-end"
        foot={
          <>
            <TileButton label={t('games.solo.playAgain')} onPress={() => void start()} busy={busy} />
            <ClayButton label={t('common.done')} onPress={onExit} tone="neutral" size="large" />
          </>
        }
      >
        <RoundMarks marks={marksOf(session.states)} />
        <Text style={[styles.quiet, { color: colors.textPrimary }]}>
          {results.learningCounted ? t('games.solo.results.streak') : t('games.solo.results.notCounted', { needed: num(results.needed), correct: num(results.firstTry) })}
        </Text>
        <Text style={quiet}>{t('lore.round.noXp')}</Text>
        {wrong}
      </GameFront>
    );
  }
  if (phase === 'intro' || !session) {
    return (
      <GameFront
        game="proverbs"
        title={t('lore.round.title')}
        line={t('lore.round.blurb')}
        how={PROVERB_ROUND_MODES.map((m) => t(MODE_KEY[m].line))}
        onBack={onExit}
        testID="game-front"
        foot={
          // A round left part-way is most likely what brought the reader back.
          open ? (
            <>
              <TileButton label={t('games.solo.continue')} onPress={() => void resume()} busy={busy} />
              <ClayButton label={t('games.solo.startNew')} onPress={() => void start()} busy={busy} tone="neutral" size="large" testID="proverb-round-start" />
            </>
          ) : (
            <TileButton label={t('games.solo.start')} onPress={() => void start()} busy={busy} testID="proverb-round-start" />
          )
        }
      >
        <View style={styles.modes} accessibilityRole="radiogroup" accessibilityLabel={t('lore.round.mode')}>
          {PROVERB_ROUND_MODES.map((m) => {
            const on = m === mode;
            return (
              <Pressable
                key={m}
                onPress={() => {
                  if (!on) haptic('select');
                  setMode(m);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t(MODE_KEY[m].name)}
                accessibilityHint={t(MODE_KEY[m].line)}
                style={({ pressed }) => [styles.mode, { backgroundColor: colors.controlTrack, borderColor: on ? colors.textPrimary : 'transparent' }, pressed && heldDim]}
              >
                <Text style={[styles.modeName, { color: colors.textPrimary }]}>{t(MODE_KEY[m].name)}</Text>
              </Pressable>
            );
          })}
        </View>
        {wrong}
      </GameFront>
    );
  }

  const item = session.items[Math.min(index, session.items.length - 1)]!;
  const last = session.states.every((s) => s.done || s.index === index);
  const verdict: Verdict | null = result
    ? {
        text: result.correct ? t(result.firstTry ? 'games.solo.rightFirstTry' : 'games.solo.right') : t(result.done ? 'games.solo.answerWas' : 'lore.round.struck'),
        correct: result.correct,
        done: result.done,
        shown: result.shown,
        next: t(last ? 'games.solo.seeResults' : 'games.solo.next'),
        onNext: next,
        busy,
      }
    : null;
  return (
    <GameGround game="proverbs">
      <ScreenHeader title={t('lore.proverbs.name')} onBack={onExit} leading="close" backLabel={t('games.solo.exit')} />
      <SoloProgress states={session.states} here={index} tone={colors.success} label={t('games.solo.progress', { n: num(index + 1), total: num(session.items.length) })} />
      <SoloFrameScope value={{ index, verdict, error, submit: (answer) => void submit(answer) }}>
        <RoundItem
          item={item}
          result={result}
          picked={picked}
          struck={struck}
          busy={busy}
          onChoose={choose}
          onAbout={(slug) => navigation.navigate('Proverb', { slug })}
        />
      </SoloFrameScope>
    </GameGround>
  );
}

/**
 * One item: the question in the round's language, the proverb (or scene) it is about, its three choices, and once done
 * the right one with the proverb's meaning and the way to its page.
 */
function RoundItem({
  item,
  result,
  picked,
  struck,
  busy,
  onChoose,
  onAbout,
}: {
  item: ProverbRoundItemView;
  result: ProverbRoundResult | null;
  picked: number | null;
  struck: readonly number[];
  busy: boolean;
  onChoose: (choice: number) => void;
  onAbout: (slug: string) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const ku = kurdishIn(item.dialect);
  const round = textIn(item.locale);
  const done = result?.done === true;
  const correction = done ? result?.correction : null;
  // The choices are meanings in the round's language, or proverbs in their own Kurdish.
  const optionSet = item.mode === 'meaning' ? round : ku;
  const english = item.locale === 'en' && locale !== 'en' && locale !== originalLocale(item.dialect);
  return (
    <SoloPage foot={<ShowAnswer busy={busy} />}>
      <View style={styles.stage}>
        <Text style={[styles.ask, dir.text, { color: colors.textSecondary }]}>{t(MODE_KEY[item.mode].ask)}</Text>
        <Piece radius={radii.xl} lip={6} faceStyle={styles.paper}>
          <Text
            {...(item.mode === 'situation' ? round.props : ku.props)}
            style={[item.mode === 'situation' ? styles.sceneText : styles.proverb, styles.onPaper, item.mode === 'situation' ? round.style : centred(ku.style)]}
            testID="proverb-round-prompt"
          >
            {/* The missing word stays a gap until it is found, then shows in its place. */}
            {item.mode === 'meaning' ? item.proverb : item.mode === 'complete' ? `${item.before} ${correction ? item.options[correction.choice] : '…'}${item.after}` : item.scene}
          </Text>
        </Piece>
        {english ? <Text style={[styles.muted, dir.text, { color: colors.textSecondary }]}>{t('lore.round.inEnglish')}</Text> : null}
      </View>
      <View style={styles.options} accessibilityLabel={t('lore.round.options')}>
        {item.options.map((o, i) => {
          const right = correction?.choice === i;
          const spent = struck.includes(i);
          const state: TileState = done ? (right ? 'right' : picked === i ? 'wrong' : 'disabled') : spent ? 'spent' : picked === i ? 'picked' : 'idle';
          return (
            <Tile
              key={i}
              label={o}
              state={state}
              disabled={busy || done || spent}
              onPress={() => onChoose(i)}
              accessibilityLabel={spent && !done ? `${o}, ${t('games.hear.struck')}` : o}
              accessibilityLanguage={optionSet.props.accessibilityLanguage}
              textStyle={[optionSet.style, spent && !done ? styles.struck : null]}
            />
          );
        })}
      </View>
      {correction ? (
        <View style={[styles.correction, { backgroundColor: colors.surface }]}>
          <Text {...ku.props} style={[styles.correctionText, { color: colors.textPrimary }, ku.style]}>
            {correction.text}
          </Text>
          {correction.translation ? (
            <Text {...textIn(correction.locale).props} style={[styles.correctionLine, { color: colors.textSecondary }, textIn(correction.locale).style]}>
              {correction.translation}
            </Text>
          ) : null}
          <Text {...textIn(correction.locale).props} style={[styles.correctionLine, { color: colors.textPrimary }, textIn(correction.locale).style]}>
            {correction.meaning}
          </Text>
          <Pressable
            onPress={() => onAbout(correction.slug)}
            accessibilityRole="link"
            style={({ pressed }) => [styles.about, { flexDirection: dir.row }, pressed && heldDim]}
          >
            <Text style={[styles.aboutText, { color: colors.primary }]}>{t('lore.round.about')}</Text>
            <Icon name="chevron-right" size={14} color={colors.primary} style={dir.flip ?? undefined} grows />
          </Pressable>
        </View>
      ) : null}
    </SoloPage>
  );
}

const styles = StyleSheet.create({
  struck: { textDecorationLine: 'line-through' },
  quiet: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center' },
  // What is asked stands in the middle of what the answers leave.
  stage: { flexGrow: 1, justifyContent: 'center', gap: spacing.md },
  muted: { fontSize: typography.sizes.text, lineHeight: 21 },
  modes: { alignSelf: 'stretch', gap: spacing.sm },
  mode: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.lg, borderWidth: 2, paddingHorizontal: spacing.md, minHeight: 52 },
  modeName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  ask: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  proverb: { ...display(typography.sizes.title), lineHeight: Math.round(typography.sizes.title * 1.35), paddingVertical: spacing.sm },
  paper: { minHeight: 132, justifyContent: 'center', paddingVertical: spacing.lg, paddingHorizontal: spacing.md },
  onPaper: { color: PIECE.cream.ink },
  sceneText: { fontSize: typography.sizes.text, lineHeight: 28 },
  options: { gap: spacing.sm },
  correction: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs },
  correctionText: { ...display(typography.sizes.text), lineHeight: Math.round(typography.sizes.text * 1.3) },
  correctionLine: { fontSize: typography.sizes.text, lineHeight: 22 },
  about: { alignItems: 'center', gap: 4, minHeight: MIN_TOUCH_TARGET, alignSelf: 'flex-start' },
  aboutText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
