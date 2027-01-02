import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { DICTIONARY_CANVAS, dictionaryStillSvg, dictionaryTileSvg, dictionaryTiles, type DictionaryTile } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { Endless } from '../theme/Endless';
import { thereAndBack, type Round } from '../theme/round';
import { useTheme } from '../theme/ThemeProvider';

/** The picture's size on the page. */
const SIZE = 232;
/** Points for one of its units. */
const UNIT = SIZE / DICTIONARY_CANVAS;
/** The square each tile is cut out with, in the picture's units: room for the tile turned and its edge. */
const BOX = 20;
/** One rise and settle of a tile, and how far it rises, in the picture's units. */
const RISE = 2.4;
const FLOATING: Round = { ms: 3200, at: (moment) => ({ y: -RISE * UNIT * thereAndBack(moment) }) };
/** How far into it each tile starts after the one before, so that they never move as one. */
const APART = 0.2;

/**
 * The dictionary's picture before anything is searched, drawn from the shared art (shared/src/art/dictionary.ts) as the
 * website draws it: an open book with the letters Kurmancî adds to the alphabet lifting off it. Each tile floats on its
 * own beat, and they hold still under Reduce Motion and off screen. It is decoration, so screen readers pass it by.
 */
export function DictionaryArt(): React.JSX.Element {
  const { scheme } = useTheme();
  const dark = scheme === 'dark';
  const still = useMemo(() => dictionaryStillSvg({ size: SIZE, dark, idPrefix: dark ? 'dictd' : 'dictl' }), [dark]);
  const tiles = useMemo(() => dictionaryTiles(dark), [dark]);
  return (
    <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="dictionary-art">
      <SvgXml xml={still} width={SIZE} height={SIZE} />
      {tiles.map((t, i) => (
        <FloatingTile key={t.ch} tile={t} beat={i} />
      ))}
    </View>
  );
}

function FloatingTile({ tile, beat }: { tile: DictionaryTile; beat: number }): React.JSX.Element {
  const alive = useMotionAlive();
  const [cx, cy] = tile.at;
  const xml = useMemo(
    () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${cx - BOX / 2} ${cy - BOX / 2} ${BOX} ${BOX}">${dictionaryTileSvg(tile)}</svg>`,
    [tile, cx, cy],
  );
  return (
    <Endless
      round={FLOATING}
      on={alive}
      phase={(1 - beat * APART) % 1}
      pointerEvents="none"
      style={[styles.tile, { left: (cx - BOX / 2) * UNIT, top: (cy - BOX / 2) * UNIT, width: BOX * UNIT, height: BOX * UNIT }]}
    >
      <SvgXml xml={xml} width={BOX * UNIT} height={BOX * UNIT} />
    </Endless>
  );
}

const styles = StyleSheet.create({
  art: { alignSelf: 'center', width: SIZE, height: SIZE },
  tile: { position: 'absolute' },
});
