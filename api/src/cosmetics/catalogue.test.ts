/**
 * The cosmetic catalogue against the shipped files. Every asset key in api/content/cosmetics.json must name a file
 * the web app serves, every file in the shop's folders must belong to a row, the made pieces must be the ones
 * scripts/generate-cosmetic-art.mjs draws, every withdrawn item must point at one of them, every price must be a step
 * of the ladder (shared shop-prices.ts), the bundles must be matching sets that save, and every description must have
 * its words in each interface language (shared shop-descriptions.ts). The members’ own pieces, never sold, are the royal
 * set the generator draws.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { GEWHER_PER_ZER, GIFTS, PLUS_ONLY_SKUS, PLUS_PLANS, PRICE_LADDER, WORDED_BUNDLES, bundleQuote, gewherPriceOf, giftSku, hasShopDescription, itemRarity } from '@kurda/shared';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const COSMETICS = join(ROOT, 'web', 'public', 'cosmetics');

interface Row {
  sku: string;
  name: string;
  description?: string;
  assetKey: string;
  price: number;
  premiumOnly: boolean;
  displayOrder: number;
  active?: boolean;
  type?: string;
}
interface Manifest {
  avatars: { key: string }[];
  icons: Row[];
  backgrounds: Row[];
  frames: Row[];
  tags: Omit<Row, 'assetKey'>[];
  members: (Row & { category: 'frame' | 'background' })[];
  bundles: { id: string; name: string; price: number; displayOrder: number; parts: string[]; gifts: { sku: string; count: number }[] }[];
}
interface Piece {
  key?: string;
  file?: string;
  ku: string;
  en: string;
}
/** The postcards' paintings sold as backgrounds, and where each is written. */
interface PostcardArt {
  POSTCARD_BACKGROUNDS: Piece[];
  postcardBackgroundFile(piece: Piece): string;
}
interface Generator {
  BACKGROUNDS: Piece[];
  ICONS: Piece[];
  FRAMES: Piece[];
  STICKERS: Piece[];
  ROYAL_FRAMES: Piece[];
  ROYAL_BACKGROUNDS: Piece[];
  backgroundFile(piece: Piece, i: number): string;
  iconFile(piece: Piece, i: number): string;
  frameFile(piece: Piece, i: number): string;
  stickerFile(piece: Piece): string;
  royalFrameFile(piece: Piece): string;
  royalBackgroundFile(piece: Piece): string;
}
type MadeRow = [string, 'background' | 'icon', string, string, string, number, boolean, number];
interface Migration {
  MADE: MadeRow[];
  REPLACED_BY: Record<string, string>;
  replacementFor(sku: string, assetKey: string | null): string | null;
}
/** A later migration that renamed pieces 1751000161000 put on sale, by their art. */
interface Renames {
  RENAMED: { assetKey: string; from: [string, string]; to: [string, string] }[];
}
/** The migration that put the frames on sale: [sku, name, description, assetKey, price, displayOrder]. */
interface FramesMigration {
  FRAMES: [string, string, string, string, number, number][];
}
/** The migration that put the animal icons on sale: [sku, name, description, assetKey, price, displayOrder]. */
interface IconsMigration {
  ICONS: [string, string, string, string, number, number][];
}
/** The migration that took two icons off sale and made the moon a full one. */
interface IconsOffSaleMigration extends Renames {
  OFF_SALE: string[];
}
/** The migration that put the postcards' paintings first among the backgrounds: [sku, name, description, assetKey, price, displayOrder]. */
interface PostcardsMigration {
  BACKGROUNDS: [string, string, string, string, number, number][];
}
/** The migration that moved prices down the ladder and put word tags and bundles on sale. */
interface OffersMigration {
  REPRICE: [string, number, number][];
  TAGS: [string, string, string, number, number][];
  BUNDLES: [string, string, number, number, string[], [string, number][]][];
}
/** The migration that lowered every price: [sku or bundle, before, after]. */
interface LoweredMigration {
  LOWERED: [string, number, number][];
  BUNDLES: [string, number, number][];
}
/** The migration that put the backgrounds that shipped free on sale: [sku, its price]. */
interface OnceFreeMigration {
  ONCE_FREE: [string, number][];
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'api', 'content', 'cosmetics.json'), 'utf8')) as Manifest;
const rows = (): (Row & { category: 'background' | 'icon' })[] => [
  ...manifest.backgrounds.map((r) => ({ ...r, category: 'background' as const })),
  ...manifest.icons.map((r) => ({ ...r, category: 'icon' as const })),
];
/** The items made by hand that the generator's pieces replaced, by their SKUs. */
const BY_HAND = /^(bg-background|icon-accessoire-icon)-/;
const made = (): (Row & { category: 'background' | 'icon' })[] => rows().filter((r) => !BY_HAND.test(r.sku));
const retired = (): (Row & { category: 'background' | 'icon' })[] => rows().filter((r) => BY_HAND.test(r.sku));
const files = (dir: string): string[] => readdirSync(join(COSMETICS, dir)).map((f) => `${dir}/${f}`);
/** The members' pieces' files, which sit in the shop's folders without being sold. */
const membersArt = (): string[] => manifest.members.flatMap((r) => (r.assetKey ? [r.assetKey] : []));

describe('the cosmetic catalogue', () => {
  let gen: Generator;
  let migration: Migration;
  let renames: Renames[];
  let framesOnSale: FramesMigration;
  let offers: OffersMigration;
  let animals: IconsMigration;
  let onceFree: OnceFreeMigration;
  let offSale: IconsOffSaleMigration;
  let lowered: LoweredMigration;
  let postcardArt: PostcardArt;
  let postcards: PostcardsMigration;
  /** A price as a later repricing left it: moved when it was still at the price it shipped at. */
  const moved = (rows: readonly [string, number, number][], key: string, price: number): number => rows.find(([k, from]) => k === key && from === price)?.[2] ?? price;
  const now = (sku: string, price: number): number => moved(lowered.LOWERED, sku, price);
  const laddered = (sku: string, price: number): number => now(sku, moved(offers.REPRICE, sku, price));

  beforeAll(async () => {
    gen = (await import(pathToFileURL(join(ROOT, 'scripts', 'generate-cosmetic-art.mjs')).href)) as Generator;
    migration = (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751000161000_code-made-cosmetics.js')).href)) as Migration;
    // in the order they were applied: a piece renamed twice goes through both names
    offSale = (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751001570000_icons-off-sale.js')).href)) as IconsOffSaleMigration;
    renames = [
      (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751000179000_tea-glass-and-sun-seal.js')).href)) as Renames,
      (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751000430000_tea-is-cay.js')).href)) as Renames,
      (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751000743000_tea-glass-is-piyan.js')).href)) as Renames,
      (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751001048000_tembur-name.js')).href)) as Renames,
      offSale,
    ];
    framesOnSale = (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751000431000_frames-to-buy.js')).href)) as FramesMigration;
    offers = (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751000890000_fairer-prices-and-bundles.js')).href)) as OffersMigration;
    animals = (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751000893000_animal-icons.js')).href)) as IconsMigration;
    postcardArt = (await import(pathToFileURL(join(ROOT, 'scripts', 'cosmetic-art', 'postcard-backgrounds.mjs')).href)) as PostcardArt;
    postcards = (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751001385000_postcard-backgrounds.js')).href)) as PostcardsMigration;
    lowered = (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751001520000_lower-prices.js')).href)) as LoweredMigration;
    onceFree = (await import(pathToFileURL(join(ROOT, 'api', 'migrations', '1751000955000_no-free-backgrounds.js')).href)) as OnceFreeMigration;
  });

  it('names a file that exists for every asset key', () => {
    const missing = rows().filter((r) => !existsSync(join(COSMETICS, r.assetKey)));
    expect(missing.map((r) => `${r.sku} → ${r.assetKey}`)).toEqual([]);
  });

  it('sells the frames the generator draws, under its names, each a file that ships and nothing in the folder besides', () => {
    const drawn = gen.FRAMES.map((p, i) => ({ sku: `frame-made-${p.key}`, file: gen.frameFile(p, i), ku: p.ku, en: p.en }));
    const selling = manifest.frames.map((r) => ({ sku: r.sku, file: `web/public/cosmetics/${r.assetKey}`, ku: r.name, en: r.description }));
    expect(selling).toEqual(drawn);
    expect(files('frames').sort()).toEqual([...manifest.frames.map((r) => r.assetKey), ...membersArt().filter((f) => f.startsWith('frames/'))].sort());
    const steps = Object.values(PRICE_LADDER.frame);
    for (const r of manifest.frames) {
      // on the frames' own steps of the ladder, and bought outright: a frame shows only while it is owned
      expect(steps, r.sku).toContain(r.price);
      expect(r.premiumOnly, r.sku).toBe(false);
    }
  });

  it('is the list of frames migration 1751000431000 puts on sale, at the prices Zêr at 100 to the euro halved, then laddered and lowered', () => {
    const fromManifest = manifest.frames.map((r) => [r.sku, r.name, r.description ?? '', r.assetKey, r.price, r.displayOrder]);
    expect(
      framesOnSale.FRAMES.map(([sku, name, description, assetKey, price, order]) => [sku, name, description, assetKey, laddered(sku, price / 2), order]),
    ).toEqual(fromManifest);
  });

  it('has a row for every background and icon on disk', () => {
    const named = new Set([...rows().map((r) => r.assetKey), ...membersArt()]);
    // A legend's own cover (backgrounds/story-<key>.webp) belongs to the library, so no shop row names it.
    const orphans = [...files('backgrounds'), ...files('icons')].filter((f) => !named.has(f) && !f.startsWith('backgrounds/story-'));
    expect(orphans).toEqual([]);
  });

  it('has an avatar entry for every avatar on disk, and a file for every entry', () => {
    const keys = manifest.avatars.map((a) => `avatars/${a.key}.png`).sort();
    expect(files('avatars').sort()).toEqual(keys);
  });

  it('has exactly what the generator draws, under its names', () => {
    const drawn = [
      ...gen.BACKGROUNDS.map((p, i) => ({ sku: `bg-made-${p.key}`, file: gen.backgroundFile(p, i), ku: p.ku, en: p.en })),
      ...postcardArt.POSTCARD_BACKGROUNDS.map((p) => ({ sku: `bg-card-${p.key}`, file: postcardArt.postcardBackgroundFile(p), ku: p.ku, en: p.en })),
      ...gen.ICONS.map((p, i) => ({ sku: `icon-made-${p.key}`, file: gen.iconFile(p, i), ku: p.ku, en: p.en })),
    ];
    const listed = made().map((r) => ({ sku: r.sku, file: `web/public/cosmetics/${r.assetKey}`, ku: r.name, en: r.description }));
    expect(listed.sort((a, b) => a.sku.localeCompare(b.sku))).toEqual(drawn.sort((a, b) => a.sku.localeCompare(b.sku)));
  });

  it('has on sale every made piece but the icons migration 1751001570000 takes off', () => {
    expect(made().filter((r) => r.active === false).map((r) => r.sku).sort()).toEqual([...offSale.OFF_SALE].sort());
    const bundled = manifest.bundles.flatMap((b) => b.parts);
    expect(offSale.OFF_SALE.filter((sku) => bundled.includes(sku))).toEqual([]);
  });

  it('prices every made piece on its kind’s ladder, with no background free', () => {
    for (const r of made()) {
      if (r.category === 'background') {
        expect(r.sku).toMatch(/^bg-(made|card)-/);
        expect(r.type).toBe('image');
        expect(Object.values(PRICE_LADDER.background), r.sku).toContain(r.price);
      } else {
        expect(r.sku.startsWith('icon-made-')).toBe(true);
        expect(Object.values(PRICE_LADDER.icon), r.sku).toContain(r.price);
      }
      expect(r.premiumOnly, r.sku).toBe(true);
    }
    expect(manifest.backgrounds.filter((r) => r.price === 0).map((r) => r.sku)).toEqual([]);
  });

  it('puts on sale, at the ladder’s first step, the backgrounds that shipped free', () => {
    const shippedFree = migration.MADE.filter((r) => r[1] === 'background' && r[5] === 0).map((r) => r[0]);
    expect(onceFree.ONCE_FREE.map(([sku]) => sku).sort()).toEqual(shippedFree.sort());
    for (const [sku, price] of onceFree.ONCE_FREE) expect(now(sku, price), sku).toBe(PRICE_LADDER.background.classic);
  });

  it('keeps every old item, withdrawn, wearing a made piece’s art and name', () => {
    const old = retired();
    expect(old.every((r) => r.active === false)).toBe(true);
    expect(old.filter((r) => r.sku.startsWith('bg-background-'))).toHaveLength(52);
    expect(old.filter((r) => r.sku.startsWith('icon-accessoire-icon-'))).toHaveLength(17);
    expect(old).toHaveLength(69);
    const byAsset = new Map(made().map((r) => [r.assetKey, r]));
    for (const r of old) {
      const piece = byAsset.get(r.assetKey);
      expect(piece, r.sku).toBeDefined();
      expect(piece!.category).toBe(r.category);
      expect([r.name, r.description]).toEqual([piece!.name, piece!.description]);
    }
  });

  it('is the catalogue migration 1751000161000 applies, under the names later migrations gave its pieces, at half its prices, laddered and lowered, none free', () => {
    // the animal icons and the postcards' paintings came later, with their own migrations (checked below)
    const later = new Set([...animals.ICONS, ...postcards.BACKGROUNDS].map(([sku]) => sku));
    const fromManifest = made()
      .filter((r) => !later.has(r.sku))
      .map((r): MadeRow => [r.sku, r.category, r.name, r.description ?? '', r.assetKey, r.price, r.premiumOnly, r.displayOrder]);
    const renamed = (row: MadeRow): MadeRow =>
      renames.flatMap((m) => m.RENAMED).reduce<MadeRow>((acc, r) => (acc[4] === r.assetKey && acc[2] === r.from[0] && acc[3] === r.from[1] ? [acc[0], acc[1], r.to[0], r.to[1], acc[4], acc[5], acc[6], acc[7]] : acc), row);
    const halved = (row: MadeRow): MadeRow => [row[0], row[1], row[2], row[3], row[4], laddered(row[0], row[5] / 2), row[6], row[7]];
    // the ones that shipped free went on sale later, worn by members as every other background is
    const sold = (row: MadeRow): MadeRow => {
      const price = row[5] === 0 ? onceFree.ONCE_FREE.find(([sku]) => sku === row[0])?.[1] : undefined;
      return price === undefined ? row : [row[0], row[1], row[2], row[3], row[4], now(row[0], price), true, row[7]];
    };
    // the postcards' paintings went in before every other background
    const shifted = (row: MadeRow): MadeRow => (row[1] === 'background' ? [row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7] + postcards.BACKGROUNDS.length] : row);
    expect(migration.MADE.map(renamed).map(halved).map(sold).map(shifted).sort()).toEqual(fromManifest.sort());
    const madeByAsset = new Map(made().map((r) => [r.assetKey, r.sku]));
    const fromRetired = Object.fromEntries(retired().map((r) => [r.sku, madeByAsset.get(r.assetKey)]));
    expect(migration.REPLACED_BY).toEqual(fromRetired);
  });

  it('is the list of animal icons migration 1751000893000 puts on sale', () => {
    const later = new Set(animals.ICONS.map(([sku]) => sku));
    const fromManifest = manifest.icons.filter((r) => later.has(r.sku)).map((r) => [r.sku, r.name, r.description ?? '', r.assetKey, r.price, r.displayOrder]);
    expect(animals.ICONS.map(([sku, name, description, assetKey, price, order]) => [sku, name, description, assetKey, now(sku, price), order])).toEqual(fromManifest);
  });

  it('puts the postcards’ paintings first among the backgrounds, as migration 1751001385000 does, and sells no postcard itself', () => {
    const first = manifest.backgrounds.slice(0, postcards.BACKGROUNDS.length);
    const today = postcards.BACKGROUNDS.map(([sku, name, description, assetKey, price, order]) => [sku, name, description, assetKey, now(sku, price), order] as const);
    expect(today).toEqual(first.map((r) => [r.sku, r.name, r.description ?? '', r.assetKey, r.price, r.displayOrder]));
    expect(postcards.BACKGROUNDS.map((r) => r[5])).toEqual(postcards.BACKGROUNDS.map((_, i) => i));
    expect(Math.min(...manifest.backgrounds.slice(postcards.BACKGROUNDS.length).map((r) => r.displayOrder))).toBe(postcards.BACKGROUNDS.length);
    // everyday steps of the ladder, so each can also be had for the gems that learning earns
    for (const [sku, , , , price] of today) expect(gewherPriceOf({ sku, category: 'background', price }), sku).toBe(price * GEWHER_PER_ZER);
  });

  it('matches an item made by hand to the art of the file it pointed at', () => {
    expect(migration.replacementFor('bg-background-15', 'backgrounds/background-15.webp')).toBe(migration.REPLACED_BY['bg-background-15']);
    // an admin's own item on a removed file takes that file's replacement
    expect(migration.replacementFor('bg-custom', 'backgrounds/background-02.webp')).toBe(migration.REPLACED_BY['bg-background-02']);
    expect(migration.replacementFor('icon-custom', 'icons/accessoire-icon-13.png')).toBe(migration.REPLACED_BY['icon-accessoire-icon-13']);
    // a removed file that never had a catalogue row falls back by category
    expect(migration.replacementFor('bg-custom', 'backgrounds/background-45.mp4')).toBe('bg-made-hevalo');
    expect(migration.replacementFor('icon-custom', 'icons/accessoire-icon-06.png')).toBe('icon-made-sterk');
    // a SKU that happens to be an Object property is not mistaken for one
    expect(migration.replacementFor('constructor', 'icons/accessoire-icon-07.png')).toBe(migration.REPLACED_BY['icon-accessoire-icon-07']);
    expect(migration.replacementFor('toString', null)).toBeNull();
    // everything else is left alone
    expect(migration.replacementFor('bg-made-zozan', 'backgrounds/made-16-zozan.webp')).toBeNull();
    expect(migration.replacementFor('streak-freeze', null)).toBeNull();
  });

  it('moves every price down to a step of its kind’s ladder, twice, and the retired items with the rest', () => {
    const kinds = new Map<string, keyof typeof PRICE_LADDER>([
      ...manifest.backgrounds.map((r) => [r.sku, 'background'] as const),
      ...manifest.icons.map((r) => [r.sku, 'icon'] as const),
      ...manifest.frames.map((r) => [r.sku, 'frame'] as const),
    ]);
    for (const [sku, from, to] of offers.REPRICE) {
      expect(Object.values(PRICE_LADDER[kinds.get(sku)!]), sku).toContain(now(sku, to));
      expect(to, sku).toBeLessThan(from);
    }
    // the animal icons, the postcards' paintings and the backgrounds that shipped free went on sale after it, already on the ladder
    const later = new Set([...animals.ICONS.map(([sku]) => sku), ...postcards.BACKGROUNDS.map(([sku]) => sku), ...onceFree.ONCE_FREE.map(([sku]) => sku)]);
    const shipped = [...manifest.backgrounds, ...manifest.icons, ...manifest.frames].filter((r) => r.price > 0 && !later.has(r.sku));
    expect(offers.REPRICE.map(([sku]) => sku).sort()).toEqual(shipped.map((r) => r.sku).sort());
    // the second time it was everything on sale, the gifts as the gift catalogue has them
    for (const [sku, from, to] of lowered.LOWERED) expect(to, sku).toBeLessThan(from);
    const catalogue = new Map([...manifest.backgrounds, ...manifest.icons, ...manifest.frames, ...manifest.tags].map((r) => [r.sku, r.price]));
    for (const g of GIFTS) catalogue.set(giftSku(g.id), g.price);
    for (const [sku, , to] of lowered.LOWERED) if (catalogue.has(sku)) expect(to, sku).toBe(catalogue.get(sku));
  });

  it('sells the word tags migration 1751000890000 puts on sale, each on the tags’ ladder', () => {
    expect(offers.TAGS.map(([sku, name, description, price, order]) => [sku, name, description, now(sku, price), order])).toEqual(manifest.tags.map((r) => [r.sku, r.name, r.description, r.price, r.displayOrder]));
    for (const r of manifest.tags) {
      expect(r.sku.startsWith('tag-'), r.sku).toBe(true);
      expect(Object.values(PRICE_LADDER.tag), r.sku).toContain(r.price);
      expect(r.premiumOnly, r.sku).toBe(false);
    }
  });

  it('sells the bundles migration 1751000890000 puts on sale, each a matching set for a third to a half less than its parts', () => {
    const today = offers.BUNDLES.map(([id, name, price, ...rest]) => [id, name, moved(lowered.BUNDLES, id, price), ...rest]);
    expect(today).toEqual(manifest.bundles.map((b) => [b.id, b.name, b.price, b.displayOrder, b.parts, b.gifts.map((g) => [g.sku, g.count])]));
    const items = new Map(
      [
        ...manifest.backgrounds.map((r) => ({ ...r, category: 'background' })),
        ...manifest.icons.map((r) => ({ ...r, category: 'icon' })),
        ...manifest.frames.map((r) => ({ ...r, category: 'frame' })),
        ...manifest.tags.map((r) => ({ ...r, category: 'tag' })),
      ].map((r) => [r.sku, r]),
    );
    const gifts = new Map(GIFTS.map((g) => [giftSku(g.id), g]));
    const prices: number[] = [];
    for (const b of manifest.bundles) {
      const parts = b.parts.map((sku) => items.get(sku)!);
      // one background, one frame, one icon and one tag, every one on sale
      expect(parts.map((p) => p?.category), b.id).toEqual(['background', 'frame', 'icon', 'tag']);
      expect(parts.every((p) => p.active !== false && p.price > 0), b.id).toBe(true);
      // a few small gifts for the bag
      for (const g of b.gifts) {
        expect(gifts.get(g.sku)?.price, g.sku).toBeLessThanOrEqual(50);
        expect(g.count).toBeGreaterThanOrEqual(1);
      }
      const quote = bundleQuote(b.price, [
        ...parts.map((p) => ({ price: p.price, quantity: 1, gift: false, owned: false })),
        ...b.gifts.map((g) => ({ price: gifts.get(g.sku)!.price, quantity: g.count, gift: true, owned: false })),
      ]);
      expect(quote.savingPercent, b.id).toBeGreaterThanOrEqual(35);
      expect(quote.savingPercent, b.id).toBeLessThanOrEqual(50);
      expect(quote.price, b.id).toBe(b.price);
      prices.push(b.price);
    }
    expect(manifest.bundles.length).toBeGreaterThanOrEqual(5);
    expect(manifest.bundles.length).toBeLessThanOrEqual(7);
    // the cheapest is an easy yes: under a month of Hevalo+
    expect(Math.min(...prices)).toBeLessThan(PLUS_PLANS.find((p) => p.id === 'monthly')!.priceCents);
    // every bundle has its words in every language (shared shop-bundles.ts), and its showpiece frame a rarity of its own
    expect([...WORDED_BUNDLES].sort()).toEqual(manifest.bundles.map((b) => b.id).sort());
    expect(itemRarity({ category: 'frame', price: items.get('frame-made-rojgirtin')!.price })).toBe('masterwork');
  });

  it('describes every item it ships in every interface language', () => {
    const items = [...manifest.backgrounds, ...manifest.icons, ...manifest.frames, ...manifest.tags];
    expect(items.filter((r) => r.description && !hasShopDescription(r.description)).map((r) => `${r.sku}: ${r.description}`)).toEqual([]);
  });

  it('dresses members in the royal set the generator draws', () => {
    const drawn = [
      ...gen.ROYAL_FRAMES.map((p) => ({ sku: `frame-plus-${p.key}`, file: gen.royalFrameFile(p), ku: p.ku, en: p.en })),
      ...gen.ROYAL_BACKGROUNDS.map((p) => ({ sku: `bg-plus-${p.key}`, file: gen.royalBackgroundFile(p), ku: p.ku, en: p.en })),
    ];
    expect(manifest.members.map((r) => ({ sku: r.sku, file: `web/public/cosmetics/${r.assetKey}`, ku: r.name, en: r.description }))).toEqual(drawn);
    for (const r of manifest.members) expect(existsSync(join(COSMETICS, r.assetKey)), r.sku).toBe(true);
    for (const r of manifest.members) {
      expect([r.premiumOnly, r.price], r.sku).toEqual([true, 0]);
      expect(r.sku.startsWith(`${r.category === 'background' ? 'bg' : r.category}-plus`), r.sku).toBe(true);
    }
    expect(manifest.members.map((r) => r.displayOrder)).toEqual(manifest.members.map((_, i) => i));
    expect(manifest.members.map((r) => r.sku)).toEqual([...PLUS_ONLY_SKUS]);
    // and none of it is for sale
    const selling = new Set([...rows(), ...manifest.frames, ...manifest.tags].map((r) => r.sku));
    expect(manifest.members.filter((r) => selling.has(r.sku)).map((r) => r.sku)).toEqual([]);
  });

  it('ships only the stickers the generator draws', () => {
    const drawn = gen.STICKERS.map((p) => gen.stickerFile(p).split('/').pop()).sort();
    expect(readdirSync(join(ROOT, 'web', 'public', 'stickers')).sort()).toEqual(drawn);
  });
});
