/**
 * How a screen makes room for the keyboard: iOS pads the bottom; Android draws edge to edge and resizes nothing itself,
 * so the view gives up the keyboard's height.
 */
import { Platform } from 'react-native';

export const KEYBOARD_ROOM = Platform.OS === 'ios' ? 'padding' : 'height';
