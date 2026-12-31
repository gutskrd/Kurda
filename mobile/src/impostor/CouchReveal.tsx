import { useEffect } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { IMPOSTOR_POINTS, couchReveal, couchScores, couchTotals, listText, meaningShown, type CouchState } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { DealRefused, type DealRefusal } from '../games/DealRefused';
import { RoundPlayed, type DailyRound } from '../games/dailyRound';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { Counter } from '../party/Counter';
import { useDirection } from '../reports/direction';
import { SectionLabel } from '../stories/ui';
import { turnCard } from '../theme/animate';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { TileButton } from '../theme/Tile';
import { CouchStep } from './CouchSteps';
import { radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { EmblemArt } from './art';
import { couchStyles } from './couchStyles';
import { kurdishStyle } from './ImpostorBoard';
import { Card } from './parts';
import { TABLE } from './table';
import { useReader } from '../games/reader';

/** One vote as a picture: the voter's counter, a pointer, and whom they named; an empty ring where they named nobody. */
function Vote({ names, voter, suspect, label }: { names: readonly string[]; voter: number; suspect: number | null; label: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View accessible accessibilityLabel={label} style={[styles.vote, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
      <Counter seat={voter} name={names[voter]!} size={32} />
      <View style={dir.flip}>
        <Icon name="chevron-right" size={16} color={colors.textSecondary} grows />
      </View>
      {suspect === null ? <View style={[styles.nobody, { borderColor: colors.textSecondary }]} /> : <Counter seat={suspect} name={names[suspect]!} size={32} />}
    </View>
  );
}

/** The round over: every card turned over, the word, who the impostors were and why it ended so, the votes and the score. */
export function CouchReveal({
  game,
  totals,
  busy,
  failed,
  ended,
  onAnother,
  onChange,
  onLeave,
}: {
  game: CouchState;
  totals: readonly number[];
  busy: boolean;
  failed: DealRefusal | null;
  /** The day's round, once its last card is out and no new batch can be dealt today. */
  ended: DailyRound | null;
  onAnother: () => void;
  onChange: () => void;
  onLeave: () => void;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale, digits } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const turn = useAnimated(reduce ? 1 : 0);
  const reveal = couchReveal(game);
  const won = reveal ? reveal.endedBy !== 'escaped' : false;
  useEffect(() => {
    // The impostor getting away is how the round ended, not somebody's mistake.
    haptic(won ? 'celebrate' : 'tap');
    playSound(won ? 'reward' : 'round');
    if (reduce) {
      turn.setValue(1);
      return;
    }
    turnCard(turn).start();
  }, [reduce, turn, won]);
  if (!reveal) return null;
  const script = kurdishStyle(game.dialect);
  const round = couchScores(game);
  const sum = couchTotals(totals, game);
  const board = game.players.map((name, seat) => ({ name, seat, round: round[seat] ?? 0, total: sum[seat] ?? 0 })).sort((a, b) => b.total - a.total || a.seat - b.seat);
  const who = reveal.impostors.map((seat) => game.players[seat]!);
  const end: TranslationKey =
    reveal.endedBy === 'escaped'
      ? 'games.impostor.end.escaped'
      : reveal.endedBy === 'guessed'
        ? 'games.impostor.end.guessed'
        : game.settings.way === 'odd'
          ? 'games.couch.end.oddCaught'
          : 'games.impostor.end.caught';
  // Why the impostors got away, said before that they did.
  const why =
    reveal.escape === 'tie'
      ? t('games.impostor.end.tie')
      : reveal.escape === 'wrong-out' && game.accused !== null
        ? t('games.impostor.end.wrongOut', { name: game.players[game.accused]! })
        : reveal.tied
          ? t('games.impostor.end.tieCaught')
          : null;
  // The second vote, for the impostor the first did not catch: caught as well, or still hidden and paid for it.
  const other = reveal.second ? (reveal.impostors.find((seat) => seat !== game.accused) ?? null) : null;
  const afterSecond: string[] = [];
  if (reveal.second && other !== null) {
    if (reveal.second.caught) afterSecond.push(t('games.impostor.caught', { name: game.players[other]! }));
    else if (reveal.second.accused !== null) afterSecond.push(t('games.impostor.end.wrongOut', { name: game.players[reveal.second.accused]! }));
  }
  if (reveal.stillHidden !== null) afterSecond.push(t('games.couch.end.stillHidden', { name: game.players[reveal.stillHidden]!, count: IMPOSTOR_POINTS.escaped }));
  // Who chose nobody said so; in a private second vote, whoever had not voted when the clock ran out did not vote.
  const voteLine = (voter: number, suspect: number | null): string =>
    suspect === null
      ? t('games.impostor.votedUnsure', { name: game.players[voter]! })
      : t('games.impostor.votedFor', { name: game.players[voter]!, target: game.players[suspect]! });
  const secondVotes = reveal.second?.votes ?? [];
  const missed = game.second?.done && game.settings.vote === 'secret' ? game.second.voters.slice(secondVotes.length) : [];
  const scaleX = turn.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 1] });
  // The turn goes a touch past flat before it settles, so the face is already there by then.
  const face = turn.interpolate({ inputRange: [0, 0.5, 0.51, 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' });
  return (
    <CouchStep
      foot={
        <>
          {failed && !ended ? <DealRefused refusal={failed} /> : null}
          {ended ? <RoundPlayed round={ended} /> : <TileButton label={t('games.couch.nextRound')} busy={busy} onPress={onAnother} />}
          <View style={[styles.pair, { flexDirection: dir.row }]}>
            {ended ? null : <ClayButton label={t('games.couch.change')} tone="neutral" size="large" onPress={onChange} style={styles.grow} />}
            <ClayButton label={t('games.couch.finish')} tone="neutral" size="large" onPress={onLeave} style={styles.grow} />
          </View>
        </>
      }
    >
      <View accessibilityLabel={t('games.impostor.table')} style={[styles.flips, { flexDirection: dir.row }]}>
        {game.players.map((name, seat) => {
          const hidden = reveal.impostors.includes(seat);
          return (
            <View key={seat} style={styles.flipWrap}>
              <Animated.View
                accessible
                accessibilityLabel={`${name}: ${hidden ? t('games.impostor.impostorTag') : reveal.word}`}
                style={[styles.flip, { borderColor: hidden ? colors.danger : 'transparent', backgroundColor: colors.glassFill, transform: [{ scaleX }] }]}
              >
                <Animated.View style={[styles.flipFace, { opacity: face }]}>
                  <EmblemArt emblem={hidden ? 'wolf' : 'deer'} size={52} />
                </Animated.View>
              </Animated.View>
              <View style={styles.flipSeat}>
                <Counter seat={seat} name={name} size={32} />
              </View>
              {/* A second line before an ellipsis: "Berfînê Xa…" is nobody's name. */}
              <Text style={[styles.flipName, { color: colors.textSecondary }]} numberOfLines={2}>
                {name}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={couchStyles.cardShadow}>
        <View style={styles.paper}>
          <Text style={[couchStyles.cardLabel, { color: TABLE.paperSoft }]}>{t('games.impostor.reveal.title')}</Text>
          <Text style={[couchStyles.cardWord, { color: TABLE.paperInk, writingDirection: script.writingDirection }]} adjustsFontSizeToFit numberOfLines={2}>
            {reveal.word}
          </Text>
          <Text style={[couchStyles.cardMeaning, { color: TABLE.paperSoft }]}>{meaningShown(reveal.meanings, reader)}</Text>
        </View>
      </View>
      <View style={styles.after}>
        <Text style={[styles.whoWas, { color: colors.textPrimary }]}>
          {who.length === 1 ? t('games.impostor.reveal.impostor', { name: who[0]! }) : t('games.couch.reveal.impostors', { names: listText(who, locale) })}
        </Text>
        {reveal.twin ? (
          <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>
            {t('games.couch.reveal.odd')} <Text style={{ writingDirection: script.writingDirection }}>{reveal.twin.word}</Text> · {meaningShown(reveal.twin.meanings, reader)}
          </Text>
        ) : null}
        {why ? <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>{why}</Text> : null}
        <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>{t(end)}</Text>
        {reveal.guessed ? (
          <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>
            {t('games.impostor.guessedWith')} <Text style={{ writingDirection: script.writingDirection }}>{reveal.guessed}</Text>
          </Text>
        ) : null}
        {afterSecond.map((line) => (
          <Text key={line} style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>
            {line}
          </Text>
        ))}
      </View>

      {reveal.votes.length > 0 || secondVotes.length > 0 || missed.length > 0 ? (
        <Card style={couchStyles.form}>
          <SectionLabel>{t('games.impostor.votes')}</SectionLabel>
          {reveal.votes.length > 0 ? (
            <View style={[styles.votes, { flexDirection: dir.row }]}>
              {reveal.votes.map((suspect, voter) => (
                <Vote key={voter} names={game.players} voter={voter} suspect={suspect} label={voteLine(voter, suspect)} />
              ))}
            </View>
          ) : null}
          {secondVotes.length > 0 || missed.length > 0 ? (
            <View style={styles.list}>
              <Text accessibilityRole="header" style={[styles.secondTitle, dir.text, { color: colors.textSecondary }]}>
                {t('games.couch.secondVote.title')}
              </Text>
              <View style={[styles.votes, { flexDirection: dir.row }]}>
                {secondVotes.map((v) => (
                  <Vote key={v.seat} names={game.players} voter={v.seat} suspect={v.for} label={voteLine(v.seat, v.for)} />
                ))}
                {missed.map((seat) => (
                  <Vote key={seat} names={game.players} voter={seat} suspect={null} label={t('games.impostor.noVote', { name: game.players[seat]! })} />
                ))}
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      <Card style={styles.score}>
        <View style={[styles.scoreRow, { flexDirection: dir.row }]}>
          <Text style={[styles.scoreHead, styles.scoreName, dir.text, { color: colors.textSecondary }]}>{t('games.couch.players')}</Text>
          <Text style={[styles.scoreHead, styles.scoreN, { color: colors.textSecondary }]}>{t('games.couch.roundPoints')}</Text>
          <Text style={[styles.scoreHead, styles.scoreN, { color: colors.textSecondary }]}>{t('games.couch.total')}</Text>
        </View>
        {board.map((row, place) => (
          <View
            key={row.seat}
            accessible
            accessibilityLabel={`${row.name}: ${t('games.couch.roundPoints')} ${row.round}, ${t('games.couch.total')} ${row.total}`}
            style={[styles.scoreRow, { flexDirection: dir.row, borderTopColor: colors.separator }, place > 0 ? styles.scoreRule : null]}
          >
            {/* The impostor is marked by the card's own sign, as on the cards above; red would read as "wrong" beside
               a green +3. */}
            <View style={[styles.scoreName, styles.scoreWho, { flexDirection: dir.row }]}>
              <Counter seat={row.seat} name={row.name} size={32} />
              {reveal.impostors.includes(row.seat) ? <EmblemArt emblem="wolf" size={24} /> : null}
              <Text style={[styles.scoreText, styles.flexText, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
                {row.name}
              </Text>
            </View>
            <Text style={[styles.scoreN, styles.scoreText, { color: row.round > 0 ? colors.success : colors.textSecondary }]}>{digits(row.round > 0 ? `+${row.round}` : 0)}</Text>
            <Text style={[styles.scoreN, styles.scoreTotal, { color: colors.textPrimary }]}>{row.total}</Text>
          </View>
        ))}
      </Card>
    </CouchStep>
  );
}

const styles = StyleSheet.create({
  paper: { alignItems: 'center', gap: 4, paddingVertical: spacing.lg, paddingHorizontal: spacing.md, borderRadius: radii.xl, backgroundColor: TABLE.paper },
  after: { alignItems: 'center', gap: spacing.xs },
  pair: { gap: spacing.sm },
  grow: { flex: 1 },
  list: { gap: spacing.sm },
  votes: { flexWrap: 'wrap', gap: spacing.sm },
  vote: { alignItems: 'center', gap: spacing.xs, borderRadius: radii.pill, padding: spacing.xs },
  nobody: { width: 32, height: 32, borderRadius: radii.pill, borderWidth: 2, borderStyle: 'dashed' },
  secondTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, marginTop: spacing.sm },
  flips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  flipWrap: { width: 78, alignItems: 'center', gap: 4 },
  flip: { width: 72, height: 88, borderWidth: 1.5, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', padding: 4 },
  flipFace: { alignItems: 'center' },
  // The counter lies on the card's foot.
  flipSeat: { marginTop: -20 },
  flipName: { fontSize: typography.sizes.text, textAlign: 'center' },
  whoWas: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  // The score's rows sit against each other with a rule between, so the table reads as one thing.
  score: { gap: 0 },
  scoreRow: { alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  scoreRule: { borderTopWidth: StyleSheet.hairlineWidth },
  scoreHead: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  scoreName: { flex: 1 },
  scoreWho: { alignItems: 'center', gap: spacing.sm },
  flexText: { flexShrink: 1 },
  scoreN: { width: 72, textAlign: 'center' },
  scoreText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  scoreTotal: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
