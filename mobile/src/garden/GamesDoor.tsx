/**
 * The way to the games, in the garden's sky: a small stamp like those of the games' own list, with the day's featured
 * game on it and "Games" under the picture, so it is understood without reading and looks new every day.
 */
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { gameEmblemHue, stampBox, stampLook, stampSvg } from '@kurda/shared';
import { useFontScale } from '../a11y/useFontScale';
import { featuredCard } from '../games/gameCards';
import { GameArt } from '../games/GameArt';
import { useKeptGameCards } from '../games/learnGames';
import { useI18n } from '../i18n/I18nContext';
import { useClock } from '../i18n/useClock';
import { useDirection } from '../reports/direction';
import { display } from '../theme/fonts';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { wordsCap } from '../theme/wordWidth';

const WIDTH = 84;
/** On a short screen, where the hill begins higher up. */
const WIDTH_SMALL = 70;
/** The paper round the picture, and the room for the word under it. */
const PAD = 9;
const WORD = 28;
/** Fewer, larger bites than a big stamp's, so that a small one is still seen as a stamp. */
const EDGE = { bite: 2.4, pitch: 7.4, corner: 1.4 };
/** A slight turn, as a stamp stuck on by hand. */
const TILT = 4;
/** How far the word grows with the reader's text size, as on a game's stamp. */
const TEXT_MAX = 1.3;

/** How wide it stands, for what lies beside it. */
export const doorWide = (small: boolean): number => (small ? WIDTH_SMALL : WIDTH);

export function GamesDoor({ small = false, onOpen }: { small?: boolean; /** Opens the games on the one the stamp shows. */ onOpen: (game: string | undefined) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { scheme } = useTheme();
  const dir = useDirection();
  const cards = useKeptGameCards();
  const todays = useClock((now) => featuredCard(cards, now)?.key ?? null);
  const today = cards.find((c) => c.key === todays) ?? null;
  const width = doorWide(small);
  const picture = width - 2 * PAD;
  const fontScale = useFontScale({ max: TEXT_MAX });
  const height = PAD + picture + Math.round(WORD * fontScale);
  const look = stampLook(scheme, gameEmblemHue(today?.emblem ?? 'peyvok'));
  const box = stampBox(width, height, look.strength, look.reach);
  const paper = useMemo(
    () => stampSvg({ width, height, paper: look.paper, glow: look.glow, strength: look.strength, reach: look.reach, ...EDGE }),
    [width, height, look.paper, look.glow, look.strength, look.reach],
  );
  return (
    <PressableScale
      onPress={() => onOpen(today?.key)}
      accessibilityRole="button"
      accessibilityLabel={today ? `${t('nav.games')}. ${t(today.name)}` : t('nav.games')}
      reach="open"
      style={[styles.door, { width, height }]}
      testID="garden-games"
    >
      <View style={{ width, height, transform: [{ rotate: `${dir.rtl ? -TILT : TILT}deg` }] }}>
        <View style={[styles.paper, { left: -box.inset, top: -box.inset }]} pointerEvents="none">
          <SvgXml xml={paper} width={box.width} height={box.height} />
        </View>
        <View style={styles.face}>
          {today ? <GameArt game={today.emblem} size={picture} /> : <View style={{ width: picture, height: picture }} />}
          <View style={styles.word}>
            <Text style={[display(Math.min(typography.sizes.text, Math.round(width * 0.2))), { color: look.ink }]} maxFontSizeMultiplier={wordsCap([t('nav.games')], picture, fontScale) ?? TEXT_MAX} numberOfLines={1}>
              {t('nav.games')}
            </Text>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // Its turned corner comes no nearer to the header's button than the next thing under it does.
  door: { marginTop: spacing.xs },
  paper: { position: 'absolute' },
  face: { flex: 1, alignItems: 'center', paddingTop: PAD },
  // Centred in what the picture leaves above the paper's edge.
  word: { flex: 1, justifyContent: 'center', paddingBottom: 3 },
});
