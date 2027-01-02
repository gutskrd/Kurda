// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import type { InventoryItem } from './cosmetics';
import { CosmeticPicker } from './CosmeticPicker';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => navigation.navigate.mockReset());
afterEach(cleanup);

const owned = (sku: string, name: string, category: string, assetUrl: string | null = null): InventoryItem => ({
  sku,
  name,
  category,
  quantity: 1,
  premiumOnly: category === 'icon',
  assetUrl,
});

const BACKGROUNDS = [
  owned('bg-made-hevalo', 'Hevalo', 'background', '/cosmetics/backgrounds/made-01-hevalo.webp'),
  owned('bg-made-gola-sin', 'Gola Şîn', 'background', '/cosmetics/backgrounds/made-06-gola-sin.webp'),
];
const ICONS = [owned('icon-made-caydan', 'Îstîkan', 'icon', '/cosmetics/icons/made-08-caydan.png')];
const FRAMES = [owned('frame_rank_gir', 'Gir frame', 'frame'), owned('frame_rank_zozan', 'Zozan frame', 'frame')];
const TAG = owned('tag_kurdish', 'Kurdish Tag', 'tag');

function open(items: InventoryItem[], { frameSku = null as string | null, equippedIcon = 'icon-made-caydan' } = {}) {
  const client = fakeClient({
    'GET /me/inventory': ok({ items, refreshedItems: [] }),
    'GET /users/me': ok({ frameSku }),
    'PUT /me/cosmetics/icon': ok({ iconSku: null }),
    'PUT /me/cosmetics/background': ok({ backgroundSku: 'bg-made-gola-sin' }),
    'PUT /me/cosmetics/frame': (body) => ok({ frameSku: (body as { sku: string | null }).sku }),
  });
  testAuth.client = client;
  const onChanged = vi.fn();
  renderWithProviders(
    <CosmeticPicker equippedBackground="bg-made-hevalo" equippedIcon={equippedIcon} iconVisible onChanged={onChanged} />,
  );
  return { client, onChanged };
}

describe('the inventory (Edit profile → Cosmetics)', () => {
  it('sorts what you own into kinds, each tab with how many there are', async () => {
    open([...BACKGROUNDS, ...ICONS, ...FRAMES, TAG]);
    const tabs = await screen.findByRole('tablist', { name: 'What you own' });
    expect(within(tabs).getAllByRole('tab').map((tab) => tab.getAttribute('aria-label'))).toEqual([
      'Backgrounds, 2 items',
      'Icons, 1 item',
      'Frames, 2 items',
      'Tags, 1 item',
    ]);
    expect(within(tabs).getByRole('tab', { name: 'Backgrounds, 2 items' }).getAttribute('aria-selected')).toBe('true');
  });

  it('names every item under its picture, and says which one you are wearing', async () => {
    open([...BACKGROUNDS, ...ICONS]);
    expect(await screen.findByText('Gola Şîn')).toBeTruthy();
    expect(screen.getByText('Hevalo')).toBeTruthy();
    // What is worn is said in words, not only drawn.
    expect(screen.getByRole('button', { name: 'Hevalo, on your profile' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gola Şîn' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Icons, 1 item' }));
    expect(screen.getByText('Îstîkan')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Îstîkan, on your profile' })).toBeTruthy();
    // The switch that hides the icon without giving it up lives with the icons.
    expect(screen.getByRole('switch', { name: 'Show the icon on my profile' })).toBeTruthy();
  });

  it('puts one on with a tap, and takes off the one you are wearing', async () => {
    const { client, onChanged } = open([...BACKGROUNDS, ...ICONS]);
    fireEvent.click(await screen.findByRole('button', { name: 'Gola Şîn' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(client.calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/me/cosmetics/background', body: { sku: 'bg-made-gola-sin' } });

    fireEvent.click(screen.getByRole('tab', { name: 'Icons, 1 item' }));
    fireEvent.click(screen.getByRole('button', { name: 'Îstîkan, on your profile' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
    expect(client.calls.filter((c) => c.method === 'PUT')[1]).toMatchObject({ path: '/me/cosmetics/icon', body: { sku: null } });
  });

  it('wears it before the server answers, ends quick taps on the last one, and puts a refused one back', async () => {
    const answers: ((r: unknown) => void)[] = [];
    const client = fakeClient({
      'GET /me/inventory': ok({ items: BACKGROUNDS, refreshedItems: [] }),
      'PUT /me/cosmetics/background': () => new Promise((resolve) => answers.push(resolve)),
    } as never);
    testAuth.client = client;
    renderWithProviders(<CosmeticPicker equippedBackground="bg-made-hevalo" equippedIcon={null} iconVisible onChanged={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Gola Şîn' }));
    expect(screen.getByRole('button', { name: 'Gola Şîn, on your profile' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hevalo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gola Şîn' }));
    expect(screen.getByRole('button', { name: 'Gola Şîn, on your profile' })).toBeTruthy();
    const puts = () => client.calls.filter((c) => c.method === 'PUT').map((c) => c.body);
    expect(puts()).toEqual([{ sku: 'bg-made-gola-sin' }]);
    await act(async () => answers[0]!({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(screen.getByRole('button', { name: 'Hevalo, on your profile' })).toBeTruthy();
    expect(screen.getByText('Can’t reach Hevalo right now. Check your connection and try again.')).toBeTruthy();
  });

  it('wears and takes off season frames here, as the Season screen does', async () => {
    const { client } = open([...BACKGROUNDS, ...FRAMES], { frameSku: 'frame_rank_zozan' });
    fireEvent.click(await screen.findByRole('tab', { name: 'Frames, 2 items' }));
    // A frame is named for its tier, in the reader's language.
    expect(screen.getByText('Gir')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Zozan season frame, on your profile' })).toBeTruthy();

    /*
     * Each tap is made inside act(), so its answer is back and the tile knows what it does before the next tap; the
     * tile's handler updates in an effect after the draw, and a tap in between would hit the handler from while the
     * first was saving.
     */
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Gir season frame' }));
    });
    expect(screen.getByRole('button', { name: 'Gir season frame, on your profile' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zozan season frame' })).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/me/cosmetics/frame', body: { sku: 'frame_rank_gir' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Gir season frame, on your profile' }));
    });
    expect(client.calls.filter((c) => c.method === 'PUT')[1]).toMatchObject({ body: { sku: null } });
    expect(screen.getByRole('button', { name: 'Gir season frame' })).toBeTruthy();
  });

  it('says where frames come from when you have none: the shop', async () => {
    open(BACKGROUNDS);
    fireEvent.click(await screen.findByRole('tab', { name: 'Frames, 0 items' }));
    expect(screen.getByText('No frames yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'See this season' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open the shop' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Shop');
  });

  it('wears a frame bought in the shop, shown round your face under its own name', async () => {
    const lale = owned('frame-made-lale', 'Xeleka Laleyan', 'frame', '/cosmetics/frames/made-01-lale.png');
    const { client } = open([...BACKGROUNDS, ...FRAMES, lale]);
    fireEvent.click(await screen.findByRole('tab', { name: 'Frames, 3 items' }));
    // Its own name, where a season frame is named for its tier.
    const tile = await screen.findByRole('button', { name: 'Xeleka Laleyan' });
    expect([...tile.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toContain('https://hevalo.app/cosmetics/small/frames/made-01-lale.webp');
    await act(async () => {
      fireEvent.click(tile);
    });
    expect(screen.getByRole('button', { name: 'Xeleka Laleyan, on your profile' })).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/me/cosmetics/frame', body: { sku: 'frame-made-lale' } });
  });

  it('shows the Kurdish tag as yours, with the way to where it is shown', async () => {
    open([...BACKGROUNDS, TAG]);
    fireEvent.click(await screen.findByRole('tab', { name: 'Tags, 1 item' }));
    expect(screen.getByText('Kurdish Tag')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Tags' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Tags');
  });

  it('wears a word tag by the name with a tap, beside the Kurdish tag that is managed with the other tags', async () => {
    const { client } = open([...BACKGROUNDS, TAG, owned('tag-dengbej', 'Dengbêj', 'tag')]);
    client.put = vi.fn(async (path: string, body?: unknown) => {
      client.calls.push({ method: 'PUT', path, body });
      return ok({});
    }) as typeof client.put;
    fireEvent.click(await screen.findByRole('tab', { name: 'Tags, 2 items' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dengbêj' }));
    await waitFor(() => expect(client.calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/me/cosmetics/tag', body: { sku: 'tag-dengbej' } }));
    expect(screen.getByRole('button', { name: 'Dengbêj, on your profile' })).toBeTruthy();
    expect(screen.getByText('Kurdish Tag')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Tags' })).toBeTruthy();
  });

  describe('the royal set', () => {
    const MEMBERS = [
      { sku: 'bg-plus-qedife', name: 'Qedîfeya Şahane', category: 'background', assetUrl: '/cosmetics/backgrounds/plus-qedife.webp' },
      { sku: 'frame-plus-tac', name: 'Xeleka Tacê', category: 'frame', assetUrl: '/cosmetics/frames/plus-tac.png' },
    ];
    /** A known adult's open checkout, the one way the phone shows Hevalo+ to someone. */
    const adultCheckout = (): CheckoutApi => {
      const none = () => undefined;
      return {
        state: { ...CLOSED, availability: 'open', products: {}, membership: { member: false, until: null, via: null, subscription: null }, platform: 'apple' },
        buy: none, restore: none, manage: none, redeemCode: none, retry: none, wake: none, dismiss: none, refreshMembership: none, giftsTold: none,
      };
    };
    function openRoyal(member: boolean, { adult = true } = {}) {
      const client = fakeClient({
        'GET /me/inventory': ok({ items: BACKGROUNDS, refreshedItems: [] }),
        'GET /shop': ok({ items: [], members: MEMBERS }),
        'PUT /me/cosmetics/background': (body) => ok({ backgroundSku: (body as { sku: string | null }).sku }),
        'PUT /me/cosmetics/frame': (body) => ok({ frameSku: (body as { sku: string | null }).sku }),
      });
      testAuth.client = client;
      const picker = <CosmeticPicker equippedBackground="bg-made-hevalo" equippedIcon={null} iconVisible member={member} onChanged={() => undefined} />;
      renderWithProviders(adult ? <CheckoutContextProvider value={adultCheckout()}>{picker}</CheckoutContextProvider> : picker);
      return client;
    }
    const tileNames = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-label')).filter((n) => n && !n.startsWith('Open'));

    it('leads each tab for a member, and goes on only with their tap', async () => {
      const client = openRoyal(true);
      expect(await screen.findByRole('button', { name: 'Qedîfeya Şahane' })).toBeTruthy();
      expect(tileNames().slice(0, 3)).toEqual(['Qedîfeya Şahane', 'Hevalo, on your profile', 'Gola Şîn']);
      expect(client.calls.some((c) => c.method === 'PUT')).toBe(false);

      fireEvent.click(screen.getByRole('button', { name: 'Qedîfeya Şahane' }));
      await waitFor(() => expect(client.calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/me/cosmetics/background', body: { sku: 'bg-plus-qedife' } }));
      expect(screen.getByRole('button', { name: 'Qedîfeya Şahane, on your profile' })).toBeTruthy();

      fireEvent.click(screen.getByRole('tab', { name: 'Frames, 1 item' }));
      fireEvent.click(screen.getByRole('button', { name: 'Xeleka Tacê' }));
      await waitFor(() => expect(client.calls.find((c) => c.path === '/me/cosmetics/frame')).toMatchObject({ method: 'PUT', body: { sku: 'frame-plus-tac' } }));
    });

    it('takes someone who is not a member to Hevalo+ instead of putting it on', async () => {
      const client = openRoyal(false);
      const velvet = await screen.findByRole('button', { name: 'Qedîfeya Şahane' });
      fireEvent.click(velvet);
      expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'looks' });
      expect(client.calls.some((c) => c.method === 'PUT')).toBe(false);
    });

    it('shows no way to Hevalo+ to someone who may not be offered it', async () => {
      const client = openRoyal(false, { adult: false });
      fireEvent.click(await screen.findByRole('button', { name: 'Qedîfeya Şahane' }));
      expect(navigation.navigate).not.toHaveBeenCalled();
      expect(client.calls.some((c) => c.method === 'PUT')).toBe(false);
    });
  });

  it('opens on the first kind you own any of, and points to the Shop for a kind you have none of', async () => {
    open(ICONS);
    expect(await screen.findByRole('button', { name: 'Îstîkan, on your profile' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Backgrounds, 0 items' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open the shop' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Shop');
  });

  it.each([
    [300, '×300', '×300'],
    [3400, '×3.4K', '×3,400'],
    [5_600_000, '×5.6M', '×5,600,000'],
  ])('says how many of a thing you hold, %i short as %s and whole for a screen reader', async (n, shown, whole) => {
    open([...BACKGROUNDS, { ...owned('box-zer', 'Sindoq', 'other'), quantity: n }]);
    fireEvent.click(await screen.findByRole('tab', { name: 'More, 1 item' }));
    const line = screen.getByText(`Sindoq ${shown}`);
    expect(line.getAttribute('aria-label')).toBe(`Sindoq ${whole}`);
    expect(getComputedStyle(line).whiteSpace).toBe('nowrap');
  });

  it('offers a search past eight of a kind, with the Kurdish letters left out', async () => {
    const many = Array.from({ length: 8 }, (_, i) => owned(`bg-${i}`, `Kilîma ${i}`, 'background'));
    open([...BACKGROUNDS, ...many]);
    const field = await screen.findByLabelText('Search what you own');
    fireEvent.change(field, { target: { value: 'gola sin' } });
    expect(screen.getByRole('button', { name: 'Gola Şîn' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kilîma 3' })).toBeNull();

    fireEvent.change(field, { target: { value: 'xyzzy' } });
    expect(screen.getByText('Nothing found')).toBeTruthy();

    // Eight or fewer: no field.
    fireEvent.click(screen.getByRole('tab', { name: 'Icons, 0 items' }));
    expect(screen.queryByLabelText('Search what you own')).toBeNull();
  });
});
