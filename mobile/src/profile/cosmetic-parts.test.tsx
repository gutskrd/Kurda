// @vitest-environment jsdom
/**
 * The equipped background and icon load on a phone: shipped art arrives as a site path, resolved against the site, and
 * art uploaded in the admin as a whole CDN address, kept as is.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { cleanup, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { CosmeticBackground, Flag, IconOverlay, PremiumSeal } from './cosmetic-parts';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const UPLOADED = `https://media.hevalo.app/cosmetic/background/${'ab'.repeat(32)}.webp`;

const src = async (container: HTMLElement): Promise<string | null | undefined> => {
  // The picture is drawn once it starts loading, an effect after the element.
  await waitFor(() => expect(container.querySelector('img')).not.toBeNull());
  return container.querySelector('img')?.getAttribute('src');
};

describe('the equipped background', () => {
  it('loads the art that ships from the website', async () => {
    const { container } = renderWithProviders(
      <CosmeticBackground background={{ sku: 'bg-made-gola-sin', assetKey: 'backgrounds/made-06-gola-sin.webp', type: 'image', url: '/cosmetics/backgrounds/made-06-gola-sin.webp', giftedBy: null }} />,
    );
    expect(await src(container)).toBe('https://hevalo.app/cosmetics/backgrounds/made-06-gola-sin.webp');
  });

  it('loads uploaded art from where the API says it is', async () => {
    const { container } = renderWithProviders(
      <CosmeticBackground background={{ sku: 'bg-new', assetKey: 'cosmetic/background/x.webp', type: 'image', url: UPLOADED, giftedBy: null }} />,
    );
    expect(await src(container)).toBe(UPLOADED);
  });
});

describe('the equipped icon', () => {
  it('loads the icon that ships from the website, and an uploaded one from the CDN', async () => {
    const shipped = renderWithProviders(
      <IconOverlay icon={{ sku: 'icon-made-caydan', assetKey: 'icons/made-08-caydan.png', url: '/cosmetics/icons/made-08-caydan.png', giftedBy: null }} size={96} />,
    );
    expect(await src(shipped.container)).toBe('https://hevalo.app/cosmetics/small/icons/made-08-caydan.webp');
    const icon = UPLOADED.replace('background', 'icon').replace('.webp', '.png');
    const uploaded = renderWithProviders(<IconOverlay icon={{ sku: 'icon-new', assetKey: 'cosmetic/icon/x.png', url: icon, giftedBy: null }} size={96} />);
    expect(await src(uploaded.container)).toBe(icon);
  });
});

describe('a member’s seal', () => {
  it('is one small mark that says it is Hevalo+ membership, rather than a word in capitals', () => {
    renderWithProviders(<PremiumSeal />);
    const seal = screen.getByRole('img', { name: 'Hevalo+ member' });
    expect(seal.textContent).toBe('');
  });
});

describe('a country’s flag', () => {
  it('holds its place while the art loads, then draws the flag, and is left out for a code with none', async () => {
    const { container } = renderWithProviders(<Flag code="NL" />);
    expect(container.innerHTML).not.toBe('');
    expect(container.querySelector('svg')).toBeNull();
    await waitFor(() => expect(container.querySelector('svg')?.getAttribute('data-markup')).toContain('<svg'));
    // The art is loaded once; a later flag draws in its first frame.
    expect(renderWithProviders(<Flag code="DE" />).container.querySelector('svg')).not.toBeNull();
    expect(renderWithProviders(<Flag code="ZZ" />).container.innerHTML).toBe('');
  });
});
