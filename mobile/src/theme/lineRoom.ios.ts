import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';

/** What each line gives up, in points: more than a box can lose to rounding, and too little to move a pixel. */
const HAIR = 0.01;

/**
 * A text's style with its lines a hair shorter than written. The iPhone leaves out a text's last line when its box is
 * even a trace too low, and far down a long page rounding takes that trace off. Boxes end on whole pixels, so the text
 * takes up the same room as before.
 */
export function lineRoom(style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  const line = StyleSheet.flatten(style)?.lineHeight;
  return typeof line === 'number' ? [style, { lineHeight: line - HAIR }] : style;
}
