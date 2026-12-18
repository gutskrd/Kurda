import { useCallback, useState } from 'react';
import { StyleSheet, type DimensionValue, type LayoutChangeEvent } from 'react-native';
import { spacing } from '../theme/tokens';

/**
 * The shops' cards three to a row, each a third of the grid's measured width less the gaps, so a short last row starts
 * on the reading side and every row lines up. A row's cards take its tallest one's height, as a wrapping row stretches
 * them. Before the grid is measured a card takes a third by share.
 */

const COLUMNS = 3;
/** Room between the cards, so each reads as a tile of its own. */
const GAP = spacing.ms;

export function useCardGrid(): { onLayout: (e: LayoutChangeEvent) => void; card: DimensionValue } {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width), []);
  return { onLayout, card: width > 0 ? Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS) : '31%' };
}

/** The grid itself; a card's label sits on its top edge, so the rows keep more room between them than the columns. */
export const cardGrid = StyleSheet.create({ grid: { flexWrap: 'wrap', columnGap: GAP, rowGap: spacing.ml } }).grid;
