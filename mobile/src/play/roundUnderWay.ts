import { useCelebrationHold } from '../badges/celebrationGate';
import { useQuietInvites } from './quietInvites';

/**
 * Call from a game; `active` while a round is being played. An invitation's banner and a badge's celebration both wait
 * for its end, so nothing covers a question or a running clock.
 */
export function useRoundUnderWay(active: boolean): void {
  useQuietInvites(active);
  useCelebrationHold(active);
}
