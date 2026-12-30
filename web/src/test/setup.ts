import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import { loadCatalogue } from '../i18n/catalogues';

/* English is fetched like every catalogue; tests read it from the start, as the app does once main.tsx has fetched it. */
await loadCatalogue('en');

/*
 * Tests never reach the network: an unstubbed request would hit the live API. Tests stub fetch themselves; anything else fails here.
 */
globalThis.fetch = (() => Promise.reject(new TypeError('tests do not reach the network'))) as typeof fetch;

/* The default one-second wait for findBy and waitFor is too short when the whole suite runs on a busy machine. */
configure({ asyncUtilTimeout: 4000 });

/* jsdom has no scrollIntoView, and calling it throws; every real browser has it, so the gap is filled here. */
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function scrollIntoView(): void {};
}

/* jsdom cannot play audio, so play() resolves silently as in a browser with sound off. */
HTMLMediaElement.prototype.play = function play(): Promise<void> {
  return Promise.resolve();
};
HTMLMediaElement.prototype.pause = function pause(): void {};

/*
 * jsdom has no user-agent stylesheet, so `<mark>Ro</mark>jda` reads as two words ("Ro jda"). Marking <mark> inline
 * makes it read as one, as in a browser.
 */
const userAgentStyles = document.createElement('style');
userAgentStyles.textContent = 'mark { display: inline }';
document.head.appendChild(userAgentStyles);

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});
