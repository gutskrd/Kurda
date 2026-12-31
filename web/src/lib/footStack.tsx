import { useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';

/** The keyboard's height as a CSS variable on the root while one is up, which the stack's floor rises over. */
const KEYBOARD_VAR = '--keyboard-h';
/** A screen's own bar at its foot (a conversation's typing bar), which the stack sits on rather than over. */
const ROOM_VAR = '--foot-room';
/** Less than this is the browser's own bars settling, not a keyboard. */
const KEYBOARD_MIN = 120;

/** The widths at which the stack is a column at the screen's foot (styles/social.css); wider, each notice keeps its own place. */
export const FOOT_WIDTH = '(max-width: 820px)';

let stack: HTMLDivElement | null = null;

/**
 * The one column every passing notice shares (styles/social.css `.foot-stack`): on a phone's width it sits just above
 * the bar of places, a typing bar or the keyboard, and lays them out bottom up in one order, so a new one never lands
 * on another. On a wide screen it is no box at all and each keeps its own corner.
 */
export function FootStack({ children }: { children: React.ReactNode }): React.ReactPortal | null {
  const node = footStack();
  return node ? createPortal(children, node) : null;
}

function footStack(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null;
  if (stack?.isConnected) return stack;
  stack = document.createElement('div');
  stack.className = 'foot-stack';
  document.body.appendChild(stack);
  watchKeyboard();
  return stack;
}

let watching = false;

/** A phone's browser shrinks only the visual viewport for its keyboard; what that leaves uncovered is written out. */
function watchKeyboard(): void {
  const view = typeof window !== 'undefined' ? window.visualViewport : null;
  if (watching || !view) return;
  watching = true;
  const root = document.documentElement;
  const fit = (): void => {
    const covered = window.innerHeight - view.height - view.offsetTop;
    if (covered > KEYBOARD_MIN) root.style.setProperty(KEYBOARD_VAR, `${Math.round(covered)}px`);
    else root.style.removeProperty(KEYBOARD_VAR);
  };
  fit();
  view.addEventListener('resize', fit);
  view.addEventListener('scroll', fit);
}

/** The bars at the screen's foot now, by their height; the tallest one is the room the stack keeps. */
const bars = new Map<HTMLElement, number>();

function writeRoom(): void {
  const room = Math.max(0, ...bars.values());
  const root = document.documentElement;
  if (room > 0) root.style.setProperty(ROOM_VAR, `${room}px`);
  else root.style.removeProperty(ROOM_VAR);
}

/** Reports a bar at the screen's foot for as long as it is there, so the notices rise above it instead of covering it. */
export function useFootRoom<T extends HTMLElement>(): (el: T | null) => void {
  const held = useRef<{ el: T; observer: ResizeObserver | null } | null>(null);
  return useCallback((el: T | null) => {
    if (held.current) {
      held.current.observer?.disconnect();
      bars.delete(held.current.el);
      held.current = null;
    }
    if (el) {
      const measure = (): void => {
        bars.set(el, Math.ceil(el.getBoundingClientRect().height));
        writeRoom();
      };
      measure();
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
      observer?.observe(el);
      held.current = { el, observer };
    }
    writeRoom();
  }, []);
}
