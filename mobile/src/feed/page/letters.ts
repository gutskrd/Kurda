import { useWindowDimensions } from 'react-native';
import { fontScaleCap } from '../../theme/tokens';

/**
 * How much larger than drawn the reader's phone sets its letters, as far as one of Home's pages can follow: a page is
 * exactly one screen high, so what is reckoned for its words and its foot grows by this much and no more.
 */
export function usePageLetters(): number {
  return Math.min(fontScaleCap.page, Math.max(1, useWindowDimensions().fontScale || 1));
}
