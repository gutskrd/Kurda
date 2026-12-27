import { describe, expect, it } from 'vitest';
import {
  resolveCosmetics,
  levelInfo,
  isPremiumActive,
  hasAccess,
  cosmeticAssetUrl,
  giftOnOffer,
  isBuiltInArtKey,
  isUploadedArtKey,
  resolveAvatarUrl,
  uploadedArtKind,
  type EquippedItem,
} from './access.js';

const url = (key: string): string => `https://cdn.test/${key}`;
const NOW = new Date('2026-08-25T12:00:00Z');
const FUTURE = new Date('2026-12-31T00:00:00Z');
const PAST = new Date('2026-01-01T00:00:00Z');

const bg = (over: Partial<EquippedItem> = {}): EquippedItem => ({
  sku: 'bg-x',
  assetKey: 'backgrounds/x.png',
  category: 'background',
  active: true,
  premiumOnly: false,
  owned: true,
  ...over,
});
const icon = (over: Partial<EquippedItem> = {}): EquippedItem => ({
  sku: 'icon-x',
  assetKey: 'icons/x.png',
  category: 'icon',
  active: true,
  premiumOnly: false,
  owned: true,
  ...over,
});

describe('isPremiumActive / hasAccess', () => {
  it('premium is active only with a future expiry', () => {
    expect(isPremiumActive(FUTURE, NOW)).toBe(true);
    expect(isPremiumActive(PAST, NOW)).toBe(false);
    expect(isPremiumActive(null, NOW)).toBe(false);
  });
  it('access = owned OR (premium_only && premium active && on sale)', () => {
    expect(hasAccess(bg({ owned: true, premiumOnly: false }), false)).toBe(true);
    expect(hasAccess(bg({ owned: false, premiumOnly: true }), true)).toBe(true);
    expect(hasAccess(bg({ owned: false, premiumOnly: true }), false)).toBe(false);
    expect(hasAccess(bg({ owned: false, premiumOnly: false }), true)).toBe(false);
  });
  it('an item taken out of the shop stays with its owner, and premium no longer lends it', () => {
    // Inactive means no longer sold; an owner keeps wearing it.
    expect(hasAccess(bg({ owned: true, active: false }), false)).toBe(true);
    expect(hasAccess(bg({ owned: true, active: false, premiumOnly: true }), true)).toBe(true);
    expect(hasAccess(bg({ owned: false, active: false, premiumOnly: true }), true)).toBe(false);
  });
  it('the royal set is worn while a member and not otherwise, whatever is owned', () => {
    const velvet = bg({ sku: 'bg-plus-qedife', premiumOnly: true, owned: false });
    expect(hasAccess(velvet, true)).toBe(true);
    expect(hasAccess(velvet, false)).toBe(false);
    // a stray grant never keeps it on after membership ends
    expect(hasAccess({ ...velvet, owned: true }, false)).toBe(false);
    // switched off in the admin console, it comes off members too
    expect(hasAccess({ ...velvet, active: false }, true)).toBe(false);
  });
});

describe('resolveCosmetics — avatar priority', () => {
  it('uploaded photo wins over a selected default avatar', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: 'profile-photo/abc.webp', selectedAvatarKey: 'default-05', premiumUntil: null, background: null, icon: null },
      url,
      NOW,
    );
    expect(r.avatarUrl).toBe('https://cdn.test/profile-photo/abc.webp');
  });
  it('resolves the selected premium default avatar while premium is active', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: 'default-05', premiumUntil: FUTURE, background: null, icon: null },
      url,
      NOW,
    );
    expect(r.avatarUrl).toBe('/cosmetics/avatars/default-05.png');
  });
  it('keeps a chosen avatar after premium lapses, now that none of them are gated', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: 'default-05', premiumUntil: PAST, background: null, icon: null },
      url,
      NOW,
    );
    expect(r.avatarUrl).toBe('/cosmetics/avatars/default-05.png');
  });
  it('falls back to default-01 when nothing is set (never null)', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: null, background: null, icon: null },
      url,
      NOW,
    );
    expect(r.avatarUrl).toBe('/cosmetics/avatars/default-01.png');
  });
});

describe('resolveCosmetics — background access + fallback', () => {
  it('owned background resolves (and survives premium expiry)', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: PAST, background: bg({ owned: true, premiumOnly: true }), icon: null },
      url,
      NOW,
    );
    expect(r.background).toEqual({
      sku: 'bg-x',
      assetKey: 'backgrounds/x.png',
      type: 'image',
      url: '/cosmetics/backgrounds/x.png',
      giftedBy: null,
    });
  });

  /** Carrying the sender through lets a profile say who a worn gift came from. */
  it('carries the sender through when the item was a gift', () => {
    const r = resolveCosmetics(
      {
        profilePhotoKey: null,
        selectedAvatarKey: null,
        premiumUntil: null,
        background: bg({ owned: true, giftedBy: { id: 'u-1', username: 'rojin' } }),
        icon: null,
      },
      url,
      NOW,
    );
    expect(r.background?.giftedBy).toEqual({ id: 'u-1', username: 'rojin' });
  });

  it('says nothing when the item was bought rather than given', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: null, background: bg({ owned: true }), icon: null },
      url,
      NOW,
    );
    expect(r.background?.giftedBy).toBeNull();
  });
  it('premium-only background: usable with active premium, gone when expired/none', () => {
    const raw = (premiumUntil: Date | null) => ({
      profilePhotoKey: null, selectedAvatarKey: null, premiumUntil,
      background: bg({ owned: false, premiumOnly: true }), icon: null,
    });
    expect(resolveCosmetics(raw(FUTURE), url, NOW).background).not.toBeNull();
    expect(resolveCosmetics(raw(PAST), url, NOW).background).toBeNull();
    expect(resolveCosmetics(raw(null), url, NOW).background).toBeNull();
  });
  it('an inactive background lent by premium resolves to default (null)', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: FUTURE, background: bg({ owned: false, active: false, premiumOnly: true }), icon: null },
      url,
      NOW,
    );
    expect(r.background).toBeNull();
  });
  it('an inactive background its owner bought still shows', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: null, background: bg({ owned: true, active: false, premiumOnly: true }), icon: null },
      url,
      NOW,
    );
    expect(r.background).toMatchObject({ sku: 'bg-x', url: '/cosmetics/backgrounds/x.png' });
  });
  it('an inactive icon its owner bought still shows', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: null, background: null, icon: icon({ owned: true, active: false }) },
      url,
      NOW,
    );
    expect(r.icon).toMatchObject({ sku: 'icon-x' });
  });
  it('detects gif and video types', () => {
    const t = (assetKey: string) =>
      resolveCosmetics({ profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: null, background: bg({ assetKey }), icon: null }, url, NOW)
        .background?.type;
    expect(t('backgrounds/a.gif')).toBe('gif');
    expect(t('backgrounds/a.mp4')).toBe('video');
    expect(t('backgrounds/a.webp')).toBe('image');
  });
});

describe('resolveCosmetics — art uploaded in the admin', () => {
  const raw = (background: EquippedItem | null, ic: EquippedItem | null) => ({
    profilePhotoKey: null,
    selectedAvatarKey: null,
    premiumUntil: null,
    background,
    icon: ic,
  });
  it('serves an equipped uploaded background and icon from the CDN', () => {
    const r = resolveCosmetics(raw(bg({ assetKey: UPLOADED_BG }), icon({ assetKey: UPLOADED_ICON })), url, NOW);
    expect(r.background).toMatchObject({ url: `https://cdn.test/${UPLOADED_BG}`, type: 'image' });
    expect(r.icon).toMatchObject({ url: `https://cdn.test/${UPLOADED_ICON}` });
  });
  it('shows nothing rather than a broken picture while storage is unconfigured', () => {
    const r = resolveCosmetics(raw(bg({ assetKey: UPLOADED_BG }), icon({ assetKey: UPLOADED_ICON })), () => null, NOW);
    expect(r.background).toBeNull();
    expect(r.icon).toBeNull();
  });
  it('lets an owner keep wearing an uploaded item that was retired', () => {
    const r = resolveCosmetics(raw(bg({ assetKey: UPLOADED_BG, active: false, owned: true }), null), url, NOW);
    expect(r.background?.url).toBe(`https://cdn.test/${UPLOADED_BG}`);
  });
});

describe('resolveCosmetics — icon', () => {
  it('owned icon resolves to a web-static url', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: null, background: null, icon: icon({ owned: true }) },
      url,
      NOW,
    );
    expect(r.icon).toEqual({
      sku: 'icon-x',
      assetKey: 'icons/x.png',
      url: '/cosmetics/icons/x.png',
      giftedBy: null,
    });
  });

  it('carries the sender through for a gifted icon too', () => {
    const r = resolveCosmetics(
      {
        profilePhotoKey: null,
        selectedAvatarKey: null,
        premiumUntil: null,
        background: null,
        icon: icon({ owned: true, giftedBy: { id: 'u-2', username: 'zana' } }),
      },
      url,
      NOW,
    );
    expect(r.icon?.giftedBy).toEqual({ id: 'u-2', username: 'zana' });
  });
  it('premium-only icon disappears when premium is not active', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: PAST, background: null, icon: icon({ owned: false, premiumOnly: true }) },
      url,
      NOW,
    );
    expect(r.icon).toBeNull();
  });
  it('hidden icon (premiumIconEnabled=false) does not render even when owned', () => {
    const r = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: null, background: null, icon: icon({ owned: true }), premiumIconEnabled: false },
      url,
      NOW,
    );
    expect(r.icon).toBeNull();
  });
  it('renders an owned icon when premiumIconEnabled is true/omitted', () => {
    const enabled = resolveCosmetics(
      { profilePhotoKey: null, selectedAvatarKey: null, premiumUntil: null, background: null, icon: icon({ owned: true }), premiumIconEnabled: true },
      url,
      NOW,
    );
    expect(enabled.icon).not.toBeNull();
  });
});

describe('resolveAvatarUrl (shared by profile + social/chat lists)', () => {
  const pub = (key: string): string => `https://cdn.test/${key}`;
  it('prefers the uploaded photo, then the default avatar, then the universal default-01', () => {
    expect(resolveAvatarUrl('profile-photo/a.webp', 'default-05', pub)).toBe('https://cdn.test/profile-photo/a.webp');
    expect(resolveAvatarUrl(null, 'default-05', pub)).toBe('/cosmetics/avatars/default-05.png');
    expect(resolveAvatarUrl(null, null, pub)).toBe('/cosmetics/avatars/default-01.png');
  });
  it('falls back to default-01 (never null) when storage is unconfigured for a photo', () => {
    expect(resolveAvatarUrl('profile-photo/a.webp', null, () => null)).toBe('/cosmetics/avatars/default-01.png');
  });
  it('resolves any built-in avatar without premium, and an unknown one to the fallback', () => {
    expect(resolveAvatarUrl(null, 'default-05', pub, false)).toBe('/cosmetics/avatars/default-05.png');
    expect(resolveAvatarUrl(null, 'default-01', pub, false)).toBe('/cosmetics/avatars/default-01.png');
    // an unrecognised key still degrades to a picture rather than to nothing
    expect(resolveAvatarUrl(null, 'bogus-key', pub, false)).toBe('/cosmetics/avatars/default-01.png');
  });
});

const SHA = 'ab'.repeat(32);
const UPLOADED_BG = `cosmetic/background/${SHA}.webp`;
const UPLOADED_ICON = `cosmetic/icon/${SHA}.png`;

describe('cosmeticAssetUrl (shop/inventory browsing)', () => {
  it('resolves built-in backgrounds and icons via the web-static base (no storage)', () => {
    expect(cosmeticAssetUrl('background', 'backgrounds/a.webp', url)).toBe('/cosmetics/backgrounds/a.webp');
    expect(cosmeticAssetUrl('background', 'backgrounds/a.mp4', url)).toBe('/cosmetics/backgrounds/a.mp4');
    expect(cosmeticAssetUrl('icon', 'icons/i.png', url)).toBe('/cosmetics/icons/i.png');
  });
  it('resolves art uploaded in the admin to the CDN, and to nothing without storage', () => {
    expect(cosmeticAssetUrl('background', UPLOADED_BG, url)).toBe(`https://cdn.test/${UPLOADED_BG}`);
    expect(cosmeticAssetUrl('icon', UPLOADED_ICON, url)).toBe(`https://cdn.test/${UPLOADED_ICON}`);
    expect(cosmeticAssetUrl('icon', UPLOADED_ICON, () => null)).toBeNull();
  });
  it('serves Hevalo+ given as a gift from its drawn picture, as any gift', () => {
    expect(cosmeticAssetUrl('plus_gift', 'gifts/made-35-plus-month.png', url, 'plus-gift-month')).toBe('/cosmetics/gifts/made-35-plus-month.png');
    expect(cosmeticAssetUrl('plus_gift', '../secrets.png', url, 'plus-gift-month')).toBeNull();
  });
  it('is null for non-cosmetic categories or a missing key', () => {
    expect(cosmeticAssetUrl('powerup', 'x', url)).toBeNull();
    expect(cosmeticAssetUrl('background', null, url)).toBeNull();
  });
});

describe('art keys', () => {
  it('tell uploaded art by its exact shape, so no other stored object passes for it', () => {
    expect(isUploadedArtKey(UPLOADED_BG)).toBe(true);
    expect(uploadedArtKind(UPLOADED_ICON)).toBe('icon');
    // a profile photo, a short hash, another extension, a path that climbs out
    expect(isUploadedArtKey(`profile-photo/${SHA}.webp`)).toBe(false);
    expect(isUploadedArtKey('cosmetic/background/abc.webp')).toBe(false);
    expect(isUploadedArtKey(`cosmetic/icon/${SHA}.svg`)).toBe(false);
    expect(isUploadedArtKey(`cosmetic/icon/../profile-photo/${SHA}.png`)).toBe(false);
    expect(uploadedArtKind('icons/made-08-caydan.png')).toBeNull();
  });
  it('accept a built-in file name for its own kind only', () => {
    expect(isBuiltInArtKey('icon', 'icons/made-08-caydan.png')).toBe(true);
    expect(isBuiltInArtKey('background', 'backgrounds/made-20-newroz.webp')).toBe(true);
    expect(isBuiltInArtKey('background', 'icons/made-08-caydan.png')).toBe(false);
    expect(isBuiltInArtKey('icon', 'icons/../index.html')).toBe(false);
    expect(isBuiltInArtKey('icon', UPLOADED_ICON)).toBe(false);
  });
  it('accept a gift’s drawn picture as a square one, and nothing that leaves its folder', () => {
    expect(isBuiltInArtKey('icon', 'gifts/made-01-cay.png')).toBe(true);
    expect(isBuiltInArtKey('background', 'gifts/made-01-cay.png')).toBe(false);
    expect(isBuiltInArtKey('icon', 'gifts/../index.html')).toBe(false);
    expect(isBuiltInArtKey('icon', 'gifts/made-01-cay.svg')).toBe(false);
  });
  it('show a gift with its drawn picture, and none for one the catalogue does not draw', () => {
    const none = () => null;
    expect(cosmeticAssetUrl('gift', null, none, 'gift-cay')).toBe('/cosmetics/gifts/made-01-cay.png');
    expect(cosmeticAssetUrl('gift', null, none, 'gift-lale')).toBe('/cosmetics/gifts/made-11-lale.png');
    expect(cosmeticAssetUrl('gift', null, none, 'gift-nisan')).toBeNull();
    expect(cosmeticAssetUrl('gift', null, none)).toBeNull();
    // a stored key that is neither a gift picture nor an upload is never served for a gift
    expect(cosmeticAssetUrl('gift', 'backgrounds/made-20-newroz.webp', none, 'gift-cay')).toBeNull();
    expect(cosmeticAssetUrl('sticker', 'icons/made-10-kevok.png', none)).toBe('/cosmetics/icons/made-10-kevok.png');
  });
});

describe('levelInfo', () => {
  it('derives level + bounded progress from xp (shared formula)', () => {
    expect(levelInfo(0).level).toBe(1);
    expect(levelInfo(100).level).toBe(2);
    const mid = levelInfo(250);
    expect(mid.level).toBe(2);
    expect(mid.progress).toBeGreaterThan(0);
    expect(mid.progress).toBeLessThan(1);
    expect(levelInfo(-5).xp).toBe(0);
  });
});

describe('giftOnOffer', () => {
  const upload = `cosmetic/icon/${'a'.repeat(64)}.webp`;
  it('offers a gift only once its picture is drawn, built in or uploaded as an icon', () => {
    expect(giftOnOffer({ sku: 'gift-cay', category: 'gift', assetKey: null })).toBe(true);
    // one an admin added, which the catalogue draws nothing for
    expect(giftOnOffer({ sku: 'gift-nisan', category: 'gift', assetKey: null })).toBe(false);
    expect(giftOnOffer({ sku: 'gift-nisan', category: 'gift', assetKey: upload })).toBe(true);
    expect(giftOnOffer({ sku: 'gift-nisan', category: 'gift', assetKey: `cosmetic/background/${'a'.repeat(64)}.webp` })).toBe(false);
  });

  it('offers the Newroz fire in March only, every year, by the UTC calendar', () => {
    const pet = { sku: 'gift-pet', category: 'gift', assetKey: upload };
    expect(giftOnOffer(pet, new Date('2031-03-01T00:00:00Z'))).toBe(true);
    expect(giftOnOffer(pet, new Date('2027-03-31T23:59:59Z'))).toBe(true);
    expect(giftOnOffer(pet, new Date('2027-04-01T00:00:00Z'))).toBe(false);
    expect(giftOnOffer(pet, new Date('2027-02-28T23:59:59Z'))).toBe(false);
  });

  it('leaves anything that is not a gift to its own rules', () => {
    expect(giftOnOffer({ sku: 'icon-zozan', category: 'icon', assetKey: null })).toBe(true);
  });
});
