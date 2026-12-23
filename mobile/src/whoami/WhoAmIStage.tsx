import { useEffect, useMemo, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { FOREHEAD, deerSilhouetteSvg, meaningShown, type GameDialect, type Meanings } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { TONES } from '../coursemap/path';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { turnCard } from '../theme/animate';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography, wash } from '../theme/tokens';
import { kindOf, kurdish } from './answerWords';
import { FILL, ON_ANSWER, PAPER, PAPER_INK, PAPER_SOFT, WHO_AM_I_TONE } from './paper';
import { useReader } from '../games/reader';

/**
 * Who Am I?'s stage on the phone, shared by the online room (WhoAmIScreen.tsx) and the game on one phone
 * (WhoAmICouch.tsx), as the website's whoami/WhoAmIStage.tsx is: the forehead cards, suggested questions, the question
 * deck with answers stamped in the dialect's own words, guess tiles, answer and judgement keys (each with a mark as
 * well as a colour), the verdict card, and what folds away. A question's meaning shows under it for beginners and at a
 * tap otherwise. Nothing here decides what may be seen: a card is drawn when handed in and the hidden mark when not.
 */

export { answerWord, kindOf } from './answerWords';
export { AnswerButtons, JudgeButtons, type Judged } from './StageAnswers';
export { GuessTiles, QuestionCard, QuestionDeck, SuggestedQuestions, TileNotes } from './StageQuestions';
export { VerdictCard, type VerdictAnswer } from './StageVerdict';
export { Fold, ScoringNote } from './StageFold';

/** A card as read: the word and its meaning. */
export interface CardFace {
  word: string;
  meanings: Meanings;
}

const STAGE = 220;
const CARD_W = STAGE * FOREHEAD.width;
const CARD_H = 64;
/** The card friends read from across a sofa: wide enough for a word set large, whatever the deer's size. */
const CARD_LARGE_W = 168;
const CARD_LARGE_H = 92;

/**
 * How a card is cut for where it is read: on the reader's own screen, small on a deer beside a banner (the mark or the
 * word alone), or large for friends reading from where they sit.
 */
export type CardCut = 'regular' | 'small' | 'large';

// ───────────────────────────────────────────────────────────── the one who wears the card

export function ForeheadCard({
  dialect,
  category,
  identity,
  size = STAGE,
  cut = 'regular',
  night = false,
  hiddenLabel,
}: {
  dialect: GameDialect;
  /** What kind of thing it is, when the card may say; null when it may not. */
  category: string | null;
  /** The card's face, once it may be read here; null while it stays hidden. */
  identity: CardFace | null;
  size?: number;
  cut?: CardCut;
  /** On the night cloth, where the deer is the evening's colour whatever the theme. */
  night?: boolean;
  /** What a screen reader calls the hidden card, where it is not the reader's own. */
  hiddenLabel?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  const { scheme } = useTheme();
  const reduce = useReducedMotion();
  const tone = TONES[night ? 'dark' : scheme][WHO_AM_I_TONE];
  const svg = useMemo(() => deerSilhouetteSvg(tone.lip, size), [tone.lip, size]);
  const turn = useRef(new Animated.Value(identity && !reduce ? 0 : 1)).current;
  const shown = !!identity;
  useEffect(() => {
    if (!shown || reduce) {
      turn.setValue(1);
      return;
    }
    turn.setValue(0);
    const anim = turnCard(turn);
    anim.start();
    return () => anim.stop();
  }, [shown, reduce, turn]);
  const rotateY = turn.interpolate({ inputRange: [0, 1], outputRange: ['90deg', '0deg'] });
  const kind = kindOf(category, t);
  const small = cut === 'small';
  const large = cut === 'large';
  // A card is never narrower than a word needs, however small the deer is drawn; only the small cut follows the deer.
  const width = small ? size * 0.62 : large ? Math.max(CARD_LARGE_W, size * FOREHEAD.width) : Math.max(CARD_W, size * FOREHEAD.width);
  const height = small ? size * 0.36 : large ? CARD_LARGE_H : CARD_H;
  return (
    <View style={[styles.stage, { width: size, height: size }]}>
      <View accessible={false} importantForAccessibility="no-hide-descendants">
        <SvgXml xml={svg} width={size} height={size} />
      </View>
      <Animated.View
        style={[
          small ? styles.cardSmall : styles.card,
          { width, minHeight: height, left: size * FOREHEAD.x - width / 2, top: size * FOREHEAD.y - height / 2, borderColor: tone.fill },
          { transform: [{ perspective: 600 }, { rotateY }, { rotate: '-2deg' }] },
        ]}
        accessibilityLiveRegion="polite"
      >
        {identity ? (
          <>
            <Text style={[small ? styles.cardWordSmall : large ? styles.cardWordLarge : styles.cardWord, kurdish(dialect)]} numberOfLines={1} adjustsFontSizeToFit>
              {identity.word}
            </Text>
            {small ? null : (
              <Text style={large ? styles.cardKindLarge : styles.cardKind} numberOfLines={1}>
                {meaningShown(identity.meanings, reader) ?? identity.meanings.en}
              </Text>
            )}
          </>
        ) : (
          <>
            <Text style={small ? styles.cardMarkSmall : styles.cardMark} accessibilityLabel={hiddenLabel ?? t('games.whoAmI.card')}>
              ?
            </Text>
            {kind && !small ? <Text style={styles.cardKind}>{kind}</Text> : null}
          </>
        )}
      </Animated.View>
    </View>
  );
}

// ───────────────────────────────────────────────────────────── the table

/** One seat at the table, as the screen in front may draw it. */
export interface TableSeat {
  seat: number;
  name: string;
  /** The reader's own seat. */
  mine: boolean;
  /** The card on this forehead, where the screen may show it; null draws the hidden mark. */
  card: CardFace | null;
  /** What kind of thing a hidden card is, when it may say. */
  kind: string | null;
  points: number;
  asked: number;
  solved: boolean;
  out: boolean;
  left: boolean;
  onTurn: boolean;
  /** While a question is being answered: whether this seat has answered or is still to; null when it has no say. */
  answer: 'answered' | 'waiting' | null;
}

const MINI = 80;
const MINI_CARD_H = 40;

/**
 * Everyone at the table as a row of small foreheads, each with name, points and questions asked, a mark for whoever has
 * their card, is out or has left, and gold round the seat on turn. Two to a row for two or four, three otherwise, so
 * six fit a phone.
 */
export function Foreheads({ dialect, seats, label }: { dialect: GameDialect; seats: readonly TableSeat[]; label: string }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const tone = TONES[scheme][WHO_AM_I_TONE];
  const svg = useMemo(() => deerSilhouetteSvg(tone.lip, MINI), [tone.lip]);
  const wide = seats.length <= 2 || seats.length === 4;
  return (
    <View accessibilityLabel={label} style={[styles.table, { flexDirection: dir.row }]}>
      {seats.map((s) => {
        const meaning = s.card ? (meaningShown(s.card.meanings, reader) ?? s.card.meanings.en) : null;
        const hidden = s.mine ? t('games.whoAmI.card') : t('games.whoAmI.hidden');
        const done = s.solved ? t('games.whoAmI.solved') : s.out ? t('games.whoAmI.out') : null;
        const tag = s.left
          ? t('games.whoAmI.seat.left')
          : s.onTurn
            ? t('games.whoAmI.seat.turn')
            : s.answer === 'answered'
              ? t('games.whoAmI.seat.answered')
              : s.answer === 'waiting'
                ? t('games.whoAmI.seat.answering')
                : done;
        // Whose turn it is in the ink of where you are; green and red only for a right guess or a player out of
        // guesses.
        const tagColour = s.left
          ? colors.textSecondary
          : s.onTurn
            ? colors.primary
            : s.answer === 'answered'
              ? colors.textSecondary
              : s.answer === 'waiting'
                ? colors.textSecondary
                : s.solved
                  ? colors.success
                  : s.out
                    ? colors.danger
                    : colors.textSecondary;
        const spoken = [
          s.name,
          s.card ? `${s.card.word}, ${meaning}` : s.kind ? `${hidden}, ${s.kind}` : hidden,
          t('games.whoAmI.points', { count: s.points }),
          t('games.whoAmI.seatAsked', { count: s.asked }),
          done,
          tag !== done ? tag : null,
        ]
          .filter((part) => !!part)
          .join(', ');
        return (
          <View
            key={s.seat}
            accessible
            accessibilityLabel={spoken}
            accessibilityState={{ selected: s.onTurn }}
            style={[
              wide ? styles.seatWide : styles.seat,
              { borderColor: s.onTurn ? colors.primary : 'transparent', backgroundColor: s.onTurn ? wash(colors.primary) : 'transparent', opacity: s.left ? 0.5 : 1 },
            ]}
          >
            <View style={styles.mini}>
              <View accessible={false} importantForAccessibility="no-hide-descendants">
                <SvgXml xml={svg} width={MINI} height={MINI} />
              </View>
              <View style={[styles.miniCard, { borderColor: s.solved ? FILL.yes.face : s.out ? FILL.no.face : tone.fill }]}>
                {s.card ? (
                  <>
                    <Text style={[styles.miniWord, kurdish(dialect)]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                      {s.card.word}
                    </Text>
                    <Text style={styles.miniMeaning} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                      {meaning}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.miniMark}>?</Text>
                    {s.kind ? (
                      <Text style={styles.miniMeaning} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                        {s.kind}
                      </Text>
                    ) : null}
                  </>
                )}
              </View>
              {s.solved || s.out ? (
                <View style={[styles.badge, { backgroundColor: s.solved ? FILL.yes.face : FILL.no.face }]}>
                  <Icon name={s.solved ? 'check' : 'close'} size={12} color={ON_ANSWER} />
                </View>
              ) : null}
            </View>
            <Text style={[styles.seatName, { color: colors.textPrimary }]} numberOfLines={1}>
              {s.name}
            </Text>
            <View style={[styles.seatStats, { flexDirection: dir.row }]}>
              <Icon name="star" size={12} color={colors.textSecondary} />
              <Text style={[styles.seatStat, { color: colors.textSecondary }]}>{s.points}</Text>
              <Icon name="question" size={12} color={colors.textSecondary} />
              <Text style={[styles.seatStat, { color: colors.textSecondary }]}>{s.asked}</Text>
            </View>
            <Text style={[styles.seatTag, { color: tagColour }]} numberOfLines={2}>
              {tag ?? ' '}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignSelf: 'center' },
  card: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: radii.sm,
    borderWidth: 3,
    backgroundColor: PAPER,
  },
  // The same card on a deer drawn small: no room round its mark, and a lighter edge.
  cardSmall: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderRadius: radii.xs, borderWidth: 2, backgroundColor: PAPER },
  cardMark: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, color: PAPER_INK },
  cardMarkSmall: { fontSize: typography.sizes.text, lineHeight: 21, fontWeight: typography.weights.bold, color: PAPER_INK },
  cardWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, color: PAPER_INK },
  cardWordSmall: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, color: PAPER_INK },
  cardWordLarge: { fontSize: typography.sizes.title, lineHeight: 38, fontWeight: typography.weights.bold, color: PAPER_INK },
  cardKind: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, color: PAPER_SOFT },
  cardKindLarge: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, color: PAPER_SOFT },

  table: { flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  // Gold round a seat marks its turn, a state not a frame; every other seat's edge is clear.
  seat: { width: '31%', alignItems: 'center', gap: 2, paddingVertical: spacing.xs, paddingHorizontal: 2, borderWidth: 2, borderRadius: radii.lg },
  seatWide: { width: '47%', alignItems: 'center', gap: 2, paddingVertical: spacing.xs, paddingHorizontal: 2, borderWidth: 2, borderRadius: radii.lg },
  mini: { alignSelf: 'stretch', height: MINI, alignItems: 'center' },
  // As wide as its seat at three to a row, and no wider than a forehead card where the seats are wide.
  miniCard: {
    position: 'absolute',
    alignSelf: 'center',
    width: '96%',
    maxWidth: 116,
    top: MINI * FOREHEAD.y - MINI_CARD_H / 2,
    minHeight: MINI_CARD_H,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: radii.sm,
    borderWidth: 2,
    backgroundColor: PAPER,
  },
  miniWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, color: PAPER_INK },
  miniMeaning: { fontSize: typography.sizes.text, color: PAPER_SOFT },
  miniMark: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, color: PAPER_INK },
  badge: { position: 'absolute', top: 0, right: 0, width: 20, height: 20, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  seatName: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, maxWidth: '100%' },
  seatStats: { alignItems: 'center', gap: 4 },
  seatStat: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, marginEnd: 4 },
  seatTag: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
