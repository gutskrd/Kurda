/**
 * A stand-in for the human check's widget (src/challenge.tsx), which tests cannot fetch: it records each widget a form
 * places and lets a test play the check answering (`widgetSays`). A site key is set for the test, as a production build
 * has one.
 */
import { vi } from 'vitest';
import type { ChallengeWidget } from '../challenge';

interface Placed {
  host: HTMLElement;
  options: Record<string, unknown>;
}

export const placed: Placed[] = [];

/** Puts the stand-in on the page and a site key in the build; `removeChallengeWidget` takes both away. */
export function installChallengeWidget(
  render: (host: HTMLElement, options: Record<string, unknown>) => string | undefined = () => `w${placed.length}`,
): ChallengeWidget & { reset: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> } {
  placed.length = 0;
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key');
  const widget = {
    render: vi.fn((host: HTMLElement, options: Record<string, unknown>) => {
      placed.push({ host, options });
      return render(host, options);
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  window.turnstile = widget;
  return widget;
}

export function removeChallengeWidget(): void {
  delete window.turnstile;
  vi.unstubAllEnvs();
  placed.length = 0;
}

/** The newest widget calls one of its callbacks, as the check does. */
export function widgetSays(callback: 'callback' | 'error-callback', ...args: unknown[]): unknown {
  const last = placed.at(-1);
  if (!last) throw new Error('no widget was placed');
  return (last.options[callback] as (...a: unknown[]) => unknown)(...args);
}
