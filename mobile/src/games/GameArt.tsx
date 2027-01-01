import { useEffect, useId, useMemo } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { GAME_EMBLEM_OPEN, GAME_EMBLEM_SAMPLES, gameEmblemGround, gameEmblemLayers, gameEmblemLoopMs, gameEmblemSvg, type CoverName, type GamePose } from '@kurda/shared';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { CroppedSvg } from '../theme/CroppedSvg';
import { useAnimated } from '../theme/useAnimated';
import { COVER_PICTURES } from './coverPictures';

/** How round a cover's corners are at a size: the same shape small and large, and the same as the website's. */
const coverRadius = (size: number): number => Math.round(size * 0.22);

/**
 * A game's cover on the phone, the same picture as on the website (shared/src/art/games.ts). It fills its square with
 * corners rounded by `coverRadius`, which also clips parts that move past the edge. It is decoration beside the game's
 * name, so screen readers skip it.
 *
 * Still, it is a ready-made picture (coverPictures.ts), since a page may show a score of them. `moving` lays the drawing's
 * parts over it and plays the cover's loop: one native-driver clock moves every part by its poses (position, turn, size,
 * opacity), with nothing redrawn. `after` starts the loop that far in, so a list of covers does not move as one. The
 * cover stays still under Reduce Motion, behind another screen and in the background.
 *
 * `open` draws it without its card: square corners, and a little more of the picture past every side, for the page the
 * game opens on, which goes on in the cover's own colour.
 */
export function GameArt({
  game,
  size = 72,
  moving = false,
  after = 0,
  open = false,
}: {
  game: CoverName;
  size?: number;
  moving?: boolean;
  after?: number;
  open?: boolean;
}): React.JSX.Element {
  // A screen can show the same cover twice, so each drawing has clip-path ids of its own.
  const idPrefix = `ga${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const reduce = useReducedMotion();
  const awake = useScreenAwake();
  const moves = moving && !reduce && awake;
  return (
    <View
      style={[{ width: size, height: size }, !open && [styles.cover, { borderRadius: coverRadius(size), backgroundColor: gameEmblemGround(game) }]]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {open ? null : <StillCover game={game} size={size} />}
      {moves ? <MovingArt game={game} size={size} idPrefix={idPrefix} after={after} open={open} /> : open ? <OpenStill game={game} size={size} idPrefix={idPrefix} /> : null}
    </View>
  );
}

/** The size up to which a cover is unpacked smaller than it was made: a row of small ones is then small in memory too. */
const SMALL = 100;

/** The cover as its picture. It stays under a moving one, so nothing is bare as the movement starts or ends. */
function StillCover({ game, size }: { game: CoverName; size: number }): React.JSX.Element {
  return <Image source={COVER_PICTURES[game]} style={{ width: size, height: size }} resizeMethod={size <= SMALL ? 'resize' : 'auto'} fadeDuration={0} testID="cover-picture" />;
}

/** Where a drawing lies over its square: on it, or, open, reaching past every side by the same share. */
function sheetOf(size: number, open: boolean): { width: number; height: number; left: number; top: number } {
  const side = open ? size * GAME_EMBLEM_OPEN : size;
  return { width: side, height: side, left: (size - side) / 2, top: (size - side) / 2 };
}

/** An open cover at rest: the only still one that is drawn, as there is one to a page. */
function OpenStill({ game, size, idPrefix }: { game: CoverName; size: number; idPrefix: string }): React.JSX.Element {
  const xml = useMemo(() => gameEmblemSvg({ game, size, idPrefix, open: true }), [game, size, idPrefix]);
  const sheet = sheetOf(size, true);
  return (
    <View style={[styles.sheet, sheet]}>
      <SvgXml xml={xml} width={sheet.width} height={sheet.height} />
    </View>
  );
}

/** What a cover's drawing shows, in its own units: its square, or, open, as much more past every side. */
const SQUARE = { x: 0, y: 0, w: 120, h: 120 };
const BLEED = 60 * (GAME_EMBLEM_OPEN - 1);
const OPEN = { x: -BLEED, y: -BLEED, w: 120 + 2 * BLEED, h: 120 + 2 * BLEED };

/** The loop's moments, 0 to 1: what every layer's poses are spaced over. */
const MOMENTS = Array.from({ length: GAME_EMBLEM_SAMPLES + 1 }, (_, i) => i / GAME_EMBLEM_SAMPLES);

function MovingArt({ game, size, idPrefix, after, open }: { game: CoverName; size: number; idPrefix: string; after: number; open: boolean }): React.JSX.Element {
  const layers = useMemo(() => gameEmblemLayers({ game, size, idPrefix, open }), [game, size, idPrefix, open]);
  const sheet = sheetOf(size, open);
  const clock = useAnimated(0);

  useEffect(() => {
    const loop = gameEmblemLoopMs(game);
    const from = (after % loop) / loop;
    let stopped = false;
    // The first time round starts partway in; after that the loop is whole.
    clock.setValue(from);
    const first = Animated.timing(clock, { toValue: 1, duration: loop * (1 - from), easing: Easing.linear, useNativeDriver: true });
    const rounds = Animated.loop(Animated.timing(clock, { toValue: 1, duration: loop, easing: Easing.linear, useNativeDriver: true }));
    first.start(({ finished }) => {
      if (!finished || stopped) return;
      clock.setValue(0);
      rounds.start();
    });
    return () => {
      stopped = true;
      first.stop();
      rounds.stop();
    };
  }, [clock, game, after]);

  const unit = size / 120;
  return (
    <View style={StyleSheet.absoluteFill}>
      {layers.map((layer, i) => {
        const art = <CroppedSvg xml={layer.svg} frame={open ? OPEN : SQUARE} painted={layer.painted} width={sheet.width} />;
        if (!layer.poses) {
          return (
            <View key={i} style={[styles.sheet, sheet]}>
              {art}
            </View>
          );
        }
        const poses = layer.poses;
        const over = (pick: (p: GamePose) => number): Animated.AnimatedInterpolation<number> => clock.interpolate({ inputRange: MOMENTS, outputRange: poses.map(pick) });
        const turn = clock.interpolate({ inputRange: MOMENTS, outputRange: poses.map((p) => `${p.r}deg`) });
        // A view turns about its middle: stepping out to the layer's pivot and back makes it turn about that instead.
        const out = { x: (layer.pivot[0] - 60) * unit, y: (layer.pivot[1] - 60) * unit };
        return (
          <Animated.View
            key={i}
            style={[
              styles.sheet,
              sheet,
              {
                opacity: over((p) => p.o),
                transform: [
                  { translateX: over((p) => p.x * unit) },
                  { translateY: over((p) => p.y * unit) },
                  { translateX: out.x },
                  { translateY: out.y },
                  { rotate: turn },
                  { scaleX: over((p) => p.sx) },
                  { scaleY: over((p) => p.sy) },
                  { translateX: -out.x },
                  { translateY: -out.y },
                ],
              },
            ]}
          >
            {art}
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // The corners clip: a part that moves past the cover's edge stops at it.
  cover: { overflow: 'hidden' },
  sheet: { position: 'absolute' },
});
