import type { StyleProp, TextStyle } from 'react-native';

/** A text's style as it is drawn: only the iPhone needs its lines a hair shorter (lineRoom.ios.ts). */
export function lineRoom(style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  return style;
}
