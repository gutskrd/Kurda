import { useId, useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { GAME_EMBLEM_OPEN, GAME_EMBLEM_SAMPLES, gameEmblemGround, gameEmblemLayers, gameEmblemLoopMs, gameEmblemSvg, type CoverName } from '@kurda/shared';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { CroppedSvg } from '../theme/CroppedSvg';
import { Endless } from '../theme/Endless';
import { keyed, type Round } from '../theme/round';
import { COVER_PICTURES } from './coverPictures';

/** How round a cover's corners are at a size: the same shape small and large, and the same as the website's. */
const coverRadius = (size: number): number => Math.round(size * 0.22);

/**
 * A game's cover on the phone, the same picture as on the website (shared/src/art/games.ts). It fills its square with
 * corners rounded by `coverRadius`, which also clips parts that move past the edge. It is decoration beside the game's
 * name, so screen readers skip it.
 *
 * Still, it is a ready-made picture (coverPictures.ts), since a page may show a score of them. `moving` lays the drawing's
 * parts over it and plays the cover's loop: every part goes through its poses (position, turn, size, opacity), with
 * nothing redrawn. `after` starts the loop that far in, so a list of covers does not move as one. The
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

/** A part that moves, or null for one that stays. */
type Move = { round: Round; about: readonly [number, number] } | null;

function MovingArt({ game, size, idPrefix, after, open }: { game: CoverName; size: number; idPrefix: string; after: number; open: boolean }): React.JSX.Element {
  const layers = useMemo(() => gameEmblemLayers({ game, size, idPrefix, open }), [game, size, idPrefix, open]);
  const sheet = sheetOf(size, open);
  const frame = open ? OPEN : SQUARE;
  const ms = gameEmblemLoopMs(game);
  const moves = useMemo(() => {
    const unit = size / 120;
    return layers.map(({ poses, pivot }): Move => {
      if (!poses) return null;
      const keys = poses.map((p, i) => ({ at: i / GAME_EMBLEM_SAMPLES, x: p.x * unit, y: p.y * unit, turn: p.r, scaleX: p.sx, scaleY: p.sy, opacity: p.o }));
      return { round: keyed(ms, keys), about: [(pivot[0] - frame.x) / frame.w, (pivot[1] - frame.y) / frame.h] };
    });
  }, [layers, size, ms, frame]);
  // On one of the poses' own moments, so that nothing has to be worked out between two of them.
  const phase = Math.round(((after % ms) / ms) * GAME_EMBLEM_SAMPLES) / GAME_EMBLEM_SAMPLES;
  return (
    <View style={StyleSheet.absoluteFill}>
      {layers.map((layer, i) => {
        const art = <CroppedSvg xml={layer.svg} frame={frame} painted={layer.painted} width={sheet.width} />;
        const move = moves[i];
        return move ? (
          <Endless key={i} {...move} on phase={phase} style={[styles.sheet, sheet]}>
            {art}
          </Endless>
        ) : (
          <View key={i} style={[styles.sheet, sheet]}>
            {art}
          </View>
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
