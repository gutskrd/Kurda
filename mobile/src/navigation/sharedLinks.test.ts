import { describe, expect, it, vi } from 'vitest';
import { buildJoinLink, friendCodeUrl } from '@kurda/shared';
import app from '../../app.json';
import { linkUrl, SITE_ORIGIN } from '../feed/api';
import { proverbUrl, riddleUrl } from '../lore/api';

vi.mock('react-native', () => import('react-native-web'));

/** Node's own parts, which this workspace's types do not describe. */
const [URLS, FS] = ['node:url', 'node:fs'];
const { fileURLToPath } = (await import(/* @vite-ignore */ URLS)) as { fileURLToPath(url: string): string };
const { readFileSync } = (await import(/* @vite-ignore */ FS)) as { readFileSync(path: string, encoding: 'utf8'): string };
const SITE_FILE = fileURLToPath(import.meta.url).replace(/mobile\/src\/navigation\/[^/]+$/, 'web/public/.well-known/apple-app-site-association');

interface Part {
  '/': string;
  caseSensitive?: boolean;
}
const { applinks } = JSON.parse(readFileSync(SITE_FILE, 'utf8')) as { applinks: { details: { appIDs: string[]; components: Part[] }[] } };
const handed = applinks.details[0]!;

/** Whether an iPhone with Hevalo on it hands over this address rather than opening the website. */
function opensHere(url: string): boolean {
  const path = new URL(url).pathname;
  return handed.components.some((part) => new RegExp(`^${part['/'].replaceAll('*', '.*')}$`, part.caseSensitive === false ? 'i' : '').test(path));
}

const ID = '6c1f0a7e-4d2b-4a3e-9a51-0e7c2b1f9d10';

describe('the website’s file of links for the iPhone', () => {
  it('names this app, which asks for the same site', () => {
    expect(handed.appIDs).toEqual([`${app.expo.ios.appleTeamId}.${app.expo.ios.bundleIdentifier}`]);
    expect(app.expo.ios.associatedDomains).toEqual([`applinks:${new URL(SITE_ORIGIN).host}`]);
  });

  it.each([
    ['a post', linkUrl({ type: 'library', id: ID })],
    ['a picture', linkUrl({ type: 'image', id: ID })],
    ['a profile', `${SITE_ORIGIN}/app/users/${ID}`],
    ['a riddle', riddleUrl('av')],
    ['a proverb', proverbUrl('av û agir')],
    ['an invite to a game', buildJoinLink('quiz', 'ABC234', { from: ID })!],
    ['a friend code', friendCodeUrl(SITE_ORIGIN, ID)],
    ['a friend code as a scan reads it', friendCodeUrl(SITE_ORIGIN, ID).toUpperCase()],
  ])('opens in Hevalo what Hevalo shares: %s', (_, url) => expect(opensHere(url)).toBe(true));

  it.each(['/', '/privacy', '/terms', '/reset-password', '/family/child', '/win/badge', '/ferheng/ku-en/av', '/app/library'])('leaves the website its own page: %s', (path) =>
    expect(opensHere(`${SITE_ORIGIN}${path}`)).toBe(false),
  );
});
