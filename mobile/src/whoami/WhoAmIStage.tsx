import { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { FOREHEAD, deerSilhouetteSvg, meaningShown, type GameDialect, type Meanings } from '@kurda/shared';
import { useFontScale, useLargeText } from '../a11y/useFontScale';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { TONES } from '../coursemap/path';
import { Counter } from '../party/Counter';
import { Avatar } from '../profile/Avatar';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { turnCard } from '../theme/animate';
import { PIECE } from '../games/pieces';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { usePageWidth } from '../theme/pageWidth';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { wordsCap } from '../theme/wordWidth';
import { useAnimated } from '../theme/useAnimated';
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
  const turn = useAnimated(identity && !reduce ? 0 : 1);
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

/**
 * A friend wearing their card: the paper on the brow of their own picture, or round one phone, where nobody has a
 * picture, on their counter.
 */
export function WornCard({ dialect, card, kind = null, name, photo, counter, face, room, large = false, lit = false }: {
  dialect: GameDialect;
  /** The card's face, where the reader may see it; null draws the hidden mark. */
  card: CardFace | null;
  kind?: string | null;
  name: string;
  photo?: string | null;
  /** The seat whose counter stands in for a picture. */
  counter?: number;
  /** How big the picture is. */
  face: number;
  /** How wide the seat's words may stand, where seats share a row: in large letters they grow only as far as they stay whole. */
  room?: number;
  large?: boolean;
  /** It is their turn: their picture is ringed. */
  lit?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const reader = useReader();
  const fontScale = useFontScale({ max: Infinity });
  const big = useLargeText();
  const cap = (words: string): number | undefined => (room === undefined ? undefined : wordsCap([words], room - spacing.sm * 2, fontScale));
  const meaning = card ? (meaningShown(card.meanings, reader) ?? card.meanings.en) : kind;
  // A small card has room for the word itself, not for what its dictionary adds in brackets.
  const under = large ? meaning : meaning?.replace(/\s*\([^)]*\)$/, '');
  return (
    <View style={styles.worn}>
      <View style={[styles.note, large && styles.noteLarge, !card && styles.noteHidden]}>
        <Text
          style={[large ? styles.noteWordLarge : styles.noteWord, card && kurdish(dialect)]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          maxFontSizeMultiplier={card ? cap(card.word) : undefined}
        >
          {card ? card.word : '?'}
        </Text>
        {under ? (
          <Text
            style={[styles.noteUnder, !card && styles.noteUnderHidden]}
            numberOfLines={big || !card ? 3 : large ? 2 : 1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={cap(under)}
          >
            {under}
          </Text>
        ) : null}
      </View>
      <View style={[styles.ring, { marginTop: -face * BROW, borderColor: lit ? colors.accentText : 'transparent' }]}>
        {counter === undefined ? <Avatar name={name} size={face} photoUrl={photo ?? null} /> : <Counter seat={counter} name={name} size={face} />}
      </View>
    </View>
  );
}

/** How much of the picture the paper covers, from its top. */
const BROW = 0.2;

// ───────────────────────────────────────────────────────────── the table

/** One seat at the table, as the screen in front may draw it. */
export interface TableSeat {
  seat: number;
  name: string;
  /** Their picture; round one phone, where nobody has one, the seat whose counter stands in for it. */
  photo?: string | null;
  counter?: number;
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

/** How big the pictures are: the fewer sit at the table, the bigger. */
const FACE_LEAST = 56;
/** The mark beside the name of somebody who has their card, or is out. */
const BADGE = 20;
const faceFor = (seats: number): number => (seats <= 2 ? 92 : seats <= 4 ? 72 : FACE_LEAST);

/**
 * Everyone round the table: each with their card, their name, and the one thing worth saying about them now (their
 * answer, that they have their card), else their points. Whoever's turn it is wears a ring. Three to a row, and four as two
 * and two, so six fit a phone; always two in large letters, whose words need the width.
 */
export function Foreheads({ dialect, seats, label }: { dialect: GameDialect; seats: readonly TableSeat[]; label: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const big = useLargeText();
  const fontScale = useFontScale({ max: Infinity });
  const two = big || seats.length <= 2 || seats.length === 4;
  // The pages round the table are padded differently, so it goes by its own width; until that is known, by the narrowest.
  const [measured, setMeasured] = useState<number | null>(null);
  const narrowest = usePageWidth() - spacing.xl * 2;
  const room = (measured ?? narrowest) * (two ? 0.47 : 0.31) - spacing.xs * 2;
  const face = big && seats.length > 2 ? FACE_LEAST : faceFor(seats.length);
  return (
    <View accessibilityLabel={label} style={[styles.table, { flexDirection: dir.row }]} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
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
        const lit = s.onTurn && !s.left;
        return (
          <View key={s.seat} accessible accessibilityLabel={spoken} accessibilityState={{ selected: s.onTurn }} style={[styles.seat, two ? styles.seatWide : styles.seatThird, { opacity: s.left ? 0.5 : 1 }]}>
            <WornCard dialect={dialect} card={s.card} kind={s.kind} name={s.name} photo={s.photo} counter={s.counter} face={face} room={room} lit={lit} />
            <View style={[styles.seatNamed, { flexDirection: dir.row }]}>
              {s.solved || s.out ? (
                <View style={[styles.badge, { backgroundColor: s.solved ? FILL.yes.face : FILL.no.face }]}>
                  <Icon name={s.solved ? 'check' : 'close'} size={12} color={ON_ANSWER} />
                </View>
              ) : null}
              <Text style={[styles.seatName, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={wordsCap([s.name], s.solved || s.out ? room - BADGE - spacing.xs : room, fontScale)}>
                {s.name}
              </Text>
            </View>
            {(tag && !lit) || (!tag && s.points > 0) ? (
              <Text style={[styles.seatTag, { color: lit || s.solved ? colors.textPrimary : colors.textSecondary }]} numberOfLines={2}>
                {s.answer === 'waiting' && !s.left ? '…' : (tag ?? t('games.whoAmI.points', { count: s.points }))}
              </Text>
            ) : null}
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
  seat: { alignItems: 'center', gap: 2, padding: spacing.xs, borderRadius: radii.lg },
  seatWide: { width: '47%' },
  seatThird: { width: '31%' },
  worn: { alignItems: 'center', alignSelf: 'stretch' },
  note: { zIndex: 1, minWidth: 64, maxWidth: '100%', minHeight: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.xs, borderBottomWidth: 3, borderBottomColor: PIECE.cream.lip, backgroundColor: PIECE.cream.face, transform: [{ rotate: '-3deg' }] },
  noteLarge: { minWidth: 148, minHeight: 64, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.sm },
  // The hidden card is the cover's yellow note.
  noteHidden: { backgroundColor: PIECE.gold.face, borderBottomColor: PIECE.gold.lip },
  noteUnderHidden: { color: PIECE.gold.ink },
  ring: { padding: 2, borderWidth: 3, borderRadius: radii.pill },
  noteWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center', color: PAPER_INK },
  noteWordLarge: { fontSize: typography.sizes.title, lineHeight: 38, fontWeight: typography.weights.bold, textAlign: 'center', color: PAPER_INK },
  noteUnder: { fontSize: typography.sizes.text, textAlign: 'center', color: PAPER_SOFT },
  badge: { width: BADGE, height: BADGE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  seatNamed: { alignItems: 'center', gap: spacing.xs, maxWidth: '100%', marginTop: 2 },
  seatName: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  seatTag: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
