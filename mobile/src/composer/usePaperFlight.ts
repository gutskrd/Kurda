import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Keyboard, View, useWindowDimensions } from 'react-native';
import { timing } from '../theme/animate';
import { useAnimated } from '../theme/useAnimated';
import type { PlaneStage } from './PaperPlane';

/** How long a sheet may take to say where it is before it goes without the plane, and the longest a flight or an unfold may take. */
const MEASURE_WAIT_MS = 250;
const PLANE_WAIT_MS = 3500;

/** Where on screen the plane is folded from. */
type Place = { x: number; y: number; width: number; height: number };

/**
 * A written post leaving as a paper plane (PaperPlane.tsx): the sheet it is folded from (`sheetRef`), where it was on
 * screen and how far it has got, the desk faded while it is away, and what to do once it has flown. However the plane's
 * animation goes, the composer closes once the post is in, and the desk comes back when it is not.
 */
export function usePaperFlight(alive: RefObject<boolean>) {
  const sheetRef = useRef<View>(null);
  const window = useWindowDimensions();
  const [plane, setPlane] = useState<{ from: Place; stage: PlaneStage } | null>(null);
  const deskFade = useAnimated(1);
  const afterFlight = useRef<(() => void) | null>(null);

  /** Folds the part of the sheet on screen into a plane: true once it is folding, false when it cannot be measured. */
  const fold = useCallback(async (): Promise<boolean> => {
    const from = await new Promise<Place | null>((resolve) => {
      if (!sheetRef.current) return resolve(null);
      // A sheet that cannot be measured at once just goes without the plane.
      const late = setTimeout(() => resolve(null), MEASURE_WAIT_MS);
      sheetRef.current.measureInWindow((x, y, width, height) => {
        clearTimeout(late);
        const top = Math.max(y, 0);
        const bottom = Math.min(y + height, window.height);
        resolve(width > 0 && bottom - top > 40 ? { x, y: top, width, height: bottom - top } : null);
      });
    });
    if (!from || !alive.current) return false;
    Keyboard.dismiss();
    setPlane({ from, stage: 'fold' });
    timing(deskFade, 0, 200).start();
    return true;
  }, [alive, deskFade, window.height]);

  /** The post did not go: the plane unfolds onto the desk. */
  const unfold = useCallback(() => setPlane((p) => p && { ...p, stage: 'back' }), []);

  /** The post is in: the plane flies off, and `then` runs once it is out of sight. */
  const fly = useCallback((then: () => void) => {
    afterFlight.current = then;
    setPlane((p) => p && { ...p, stage: 'fly' });
  }, []);

  const planeDone = useCallback(
    (stage: PlaneStage) => {
      if (stage === 'fly') {
        const next = afterFlight.current;
        afterFlight.current = null;
        next?.();
        return;
      }
      deskFade.setValue(1);
      setPlane(null);
    },
    [deskFade],
  );
  const planeStage = plane?.stage;
  useEffect(() => {
    if (planeStage !== 'fly' && planeStage !== 'back') return;
    const stuck = setTimeout(() => planeDone(planeStage), PLANE_WAIT_MS);
    return () => clearTimeout(stuck);
  }, [planeStage, planeDone]);

  return { sheetRef, plane, deskFade, fold, unfold, fly, planeDone };
}
