import { haptic } from './haptics';
import { playSound } from './sounds';

/**
 * A right or wrong answer in a game or drill, felt and heard as a lesson's is, so the app has one voice for "right"
 * and "not quite". A lesson adds its climbing run of right answers (lesson/LessonPlayerScreen.tsx).
 */
export function feelVerdict(right: boolean): void {
  haptic(right ? 'correct' : 'wrong');
  playSound(right ? 'correct' : 'wrong');
}
