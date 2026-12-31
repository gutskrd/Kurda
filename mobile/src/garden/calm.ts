import { useReducedMotion } from '../a11y/useReducedMotion';
import { deviceSwitch } from '../feedback/devicePref';

/**
 * Settings → Calm garden: whether the garden keeps still on this phone, as it does when the phone asks for less motion.
 * Nothing drifts or falls over it, its fire and its signs hold still, and the bee and the sparrow only fade in and out
 * where they sit; what the learner does still answers as before.
 * The stored switch is the garden's motion, on by default, so calm is stored as "off".
 */
const motion = deviceSwitch('hevalo_garden_motion');

export const loadGardenMotion = motion.load;
export const setGardenMotion = motion.set;
export const resetGardenMotion = motion.reset;

/** Calm garden as a switch: on when the garden keeps still. */
export function useCalmGarden(): [boolean, (calm: boolean) => void] {
  const [moving, setMoving] = motion.useSwitch();
  return [!moving, (calm) => setMoving(!calm)];
}

/** Whether the garden keeps still: asked for in Settings, or by the phone. */
export function useGardenStill(): boolean {
  const [moving] = motion.useSwitch();
  return useReducedMotion() || !moving;
}
