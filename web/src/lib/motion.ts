import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { lensAt, planSwitch } from '@kurda/shared';

/**
 * Timing that components need from JavaScript; the motion tokens live in styles/tokens.css and the movements in
 * styles/motion.css.
 */

/** The reader asked for less motion: everything becomes a fade, or jumps to its end. */
export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

/**
 * Whether an element is in front of the reader: its tab is visible and it is on screen. Decorative loops run only
 * then. Without IntersectionObserver (old browsers, tests) the element counts as on screen.
 */
export function useInFront(ref: RefObject<Element | null>): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const onVisibility = (): void => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    const el = ref.current;
    const watcher =
      el && typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            const last = entries[entries.length - 1];
            if (last) setOnScreen(last.isIntersecting);
          })
        : null;
    if (el) watcher?.observe(el);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      watcher?.disconnect();
    };
  }, [ref]);
  return visible && onScreen;
}

/**
 * Keeps a segmented control's chosen ground (`capsule`) under its chosen option (`chosen`, a selector within the
 * control) and moves it there when the choice changes as every selector does (shared selector-lens.ts): lifted, glided
 * and settled, transform and opacity only. It is placed before the first paint and again when the control is resized,
 * without moving; under Reduce Motion it is simply placed.
 */
export function useSlidingCapsule(control: RefObject<HTMLElement | null>, capsule: RefObject<HTMLElement | null>, chosen: string, value: string): void {
  const last = useRef<{ x: number; y: number; w: number } | null>(null);
  const place = useCallback(
    (slide: boolean): void => {
      const cap = capsule.current;
      const on = control.current?.querySelector<HTMLElement>(chosen);
      if (!cap || !on) return;
      const to = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth };
      Object.assign(cap.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.w}px`, height: `${on.offsetHeight}px` });
      const from = last.current;
      last.current = to;
      if (!slide || !from || prefersReducedMotion() || typeof cap.animate !== 'function') return;
      if (from.x === to.x && from.y === to.y && from.w === to.w) return;
      // Sampled a frame at a time from here to there, the ground lifting, stretching with its speed and settling back.
      const move = planSwitch(0, 1, 0);
      const frames: Keyframe[] = [];
      let t = 0;
      for (;;) {
        const f = lensAt(move, t);
        const own = from.w + (to.w - from.w) * f.at;
        const w = own * (1 + f.stretch) * f.scale;
        const left = from.x + (to.x - from.x) * f.at - (w - own) / 2;
        frames.push({ transform: `translate(${left - to.x}px, ${(from.y - to.y) * (1 - f.at)}px) scale(${w / to.w}, ${f.scale * f.squash})`, opacity: 0.35 + 0.65 * f.tint });
        if (f.phase === 'rest') break;
        t += 1000 / 60;
      }
      cap.classList.add('is-lens');
      const settle = (): void => cap.classList.remove('is-lens');
      void cap.animate(frames, { duration: t, easing: 'linear' }).finished.then(settle, settle);
    },
    [control, capsule, chosen],
  );
  useLayoutEffect(() => place(true), [place, value]);
  useEffect(() => {
    const box = control.current;
    if (!box || typeof ResizeObserver !== 'function') return;
    const watch = new ResizeObserver(() => place(false));
    watch.observe(box);
    return () => watch.disconnect();
  }, [control, place]);
}
