import { describe, expect, it } from 'vitest';

/*
 * The app stands in a centred column on an unfolded phone or a tablet, so a page that lays itself out by the window's
 * width runs past its own edge there: a story lost its ✕, a camera half its picture. Only what is drawn over the whole
 * window may read that width.
 */
const OVER_THE_WINDOW = [
  // Sheets, menus and moments in a window of their own.
  'chat/MessageMenu.tsx',
  'composer/PictureStickers.tsx',
  'composer/PictureViewer.tsx',
  'feed/DrawnSheet.tsx',
  'gifts/GiftUnwrap.tsx',
  'leagues/LeagueCeremony.tsx',
  'lesson/components/PromptWords.tsx',
  'ranks/Celebration.tsx',
  'shop/ProfilePreview.tsx',
  'shop/ShopScreen.tsx',
  'theme/HeldMenu.tsx',
  'theme/PlusMenu.tsx',
  // No wider than its own rays.
  'gifts/GiftLight.tsx',
  // On an iPhone only, where the window is never wider than the page.
  'navigation/ScreenHeader.ios.tsx',
  'theme/BottomSheet.ios.tsx',
  // Places found in the window, and the phone's insets.
  'navigation/SafeAreaFloor.tsx',
  'roj/MemoriesRow.tsx',
  'theme/WhyBubble.tsx',
  // The measure itself.
  'theme/pageWidth.ts',
];

const FILES = 'node:fs';

function readsWidth(source: string): boolean {
  if (/const \{[^}\n]*\bwidth\b[^}\n]*\} = useWindowDimensions\(\)/.test(source) || /(useWindowDimensions\(\)|get\('window'\))\.width/.test(source)) return true;
  if (/\(useWindowDimensions\(\)/.test(source)) return true;
  return [...source.matchAll(/const (\w+) = useWindowDimensions\(\);/g)].some(([, name]) => new RegExp(`(?<![.\\w])${name}\\.width\\b`).test(source));
}

describe('what reads the window’s width', () => {
  it('is only what is drawn over the whole window', async () => {
    const { readFileSync, readdirSync } = (await import(/* @vite-ignore */ FILES)) as {
      readFileSync: (path: URL, encoding: 'utf8') => string;
      readdirSync: (path: URL, options: { recursive: true; encoding: 'utf8' }) => string[];
    };
    const src = new URL('../', import.meta.url);
    const found = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((name) => /\.tsx?$/.test(name) && !name.includes('.test.') && !name.includes('testing/'))
      .filter((name) => readsWidth(readFileSync(new URL(name, src), 'utf8')));
    expect(found.sort()).toEqual([...OVER_THE_WINDOW].sort());
  });
});
