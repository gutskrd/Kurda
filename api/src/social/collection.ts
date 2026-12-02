import type pg from 'pg';
import {
  COLLECTION_LIST_MAX,
  COLLECTION_PEOPLE_MAX,
  giverSealLevel,
  type CollectionGift,
  type CollectionIcon,
  type CollectionList,
  type CollectionPerson,
  type CollectionResponse,
  type GiftStanding,
} from '@kurda/shared';
import { cosmeticAssetUrl, isPremiumActive, premiumUntilSql, resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { notBlockedSql } from '../friends/blocked.js';
import { availableSql } from '../moderation/availability.js';
import { shownToSql } from '../users/age.js';
import type { SocialService } from './service.js';

/** The answer of a profile that keeps its detail from the viewer. */
const KEPT: CollectionResponse = { private: true, icons: { items: [], total: 0 }, received: { items: [], total: 0 } };

interface GiftRow {
  sku: string;
  name: string;
  category: string;
  asset_key: string | null;
  n: number;
  last_at: Date;
  total: number;
}

/** Somebody at the other end of a gift, as read beside it; all null where the viewer may not see them. */
interface PersonColumns {
  id: string | null;
  username: string | null;
  display_name: string | null;
  profile_photo_key: string | null;
  selected_avatar_key: string | null;
  premium_until: Date | null;
}

interface PersonRow extends PersonColumns {
  sku: string;
  at: Date;
}

interface StandingRow {
  given: number;
  given_to: number;
  plus_given: number;
  received_from: number;
}

/** SQL: the gift `g` still counts, which a Hevalo+ gift its giver had refunded does not. */
const COUNTED = `NOT EXISTS (SELECT 1 FROM plus_gifts pg WHERE pg.gift_id = g.id AND pg.state = 'refunded')`;

/**
 * SQL: the gift `g` is still held by its recipient, some unit of it not sold back in the gift vault (vault/service.ts).
 * The recipient's side counts only what they hold; the giver's side counts what was given, sold or not.
 */
const HELD = `g.sold < g.quantity`;

/**
 * The giver's seal a profile wears beside its badges (shared `giverSealLevel`): by the different people they have given a
 * gift to, as their gift wall counts them; 0 before they have given any. Shown wherever the collection itself is.
 */
export async function giverSealOf(db: Pick<pg.Pool, 'query'>, userId: string): Promise<number> {
  const r = await db.query<{ n: number }>(`SELECT count(DISTINCT g.to_user_id)::int AS n FROM gifts g WHERE g.from_user_id = $1 AND ${COUNTED}`, [userId]);
  return giverSealLevel(r.rows[0]?.n ?? 0);
}

/** Most givers a profile's standing names. */
const TOP_GIVERS = 3;

interface IconRow extends PersonColumns {
  sku: string;
  name: string;
  asset_key: string | null;
  worn: boolean;
  total: number;
}

/** SQL: the account `p` is one the viewer (`viewer`, a parameter) may be told gave or got a gift, as `CollectionPerson` says. */
const namedToSql = (viewer: string): string =>
  `p.deleted_at IS NULL AND ${availableSql('p')} AND ${notBlockedSql('p.id', viewer)} AND ${shownToSql('p', viewer)}`;

/** Who is at the other end, as the apps are sent them; null where the viewer may not see them. */
function personOf(row: PersonColumns, publicUrl: PublicUrl): CollectionPerson | null {
  if (!row.id || !row.username) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: resolveAvatarUrl(row.profile_photo_key, row.selected_avatar_key, publicUrl, isPremiumActive(row.premium_until)),
  };
}

/**
 * A profile's collection besides its badges: the icons they own, with the one they wear and who gave any that came as
 * a gift, and the gifts they were given, as items with how many of each and who gave them. It follows the profile's
 * own gate (`SocialService.access`), so a block hides it and a private profile shows none of it. A giver is named to
 * each viewer only as people are named anywhere: not across a block with the viewer, not once their account is gone or
 * not available, and a minor or an account of unknown age only to themselves and their friends; otherwise the gift is
 * from a member, unnamed. Only the owner sees what they sent. Lists are cut at `COLLECTION_LIST_MAX` items and
 * `COLLECTION_PEOPLE_MAX` people. Their standing as a giver and receiver comes with it, as counts of gifts and of people,
 * never of money, and names among their top givers only those the viewer may see. A gift sold back in the gift vault is
 * no longer theirs, so the received side counts only what they still hold; what they gave counts in full.
 */
export class CollectionService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly social: Pick<SocialService, 'access'>,
  ) {}

  async collection(viewerId: string | null, targetId: string, publicUrl: PublicUrl): Promise<CollectionResponse> {
    const { private: kept } = await this.social.access(viewerId, targetId);
    if (kept) return KEPT;
    const own = viewerId !== null && viewerId === targetId;
    const [icons, received, sent, standing] = await Promise.all([
      this.icons(targetId, viewerId, publicUrl),
      this.gifts('to', targetId, viewerId, publicUrl),
      own ? this.gifts('from', targetId, viewerId, publicUrl) : Promise.resolve(undefined),
      this.standing(targetId, viewerId, publicUrl),
    ]);
    return { private: false, icons, received, ...(sent ? { sent } : {}), standing };
  }

  /** How much they gave and to how many people, Hevalo+ among it, how many gave to them, and who gave them most. */
  private async standing(userId: string, viewer: string | null, publicUrl: PublicUrl): Promise<GiftStanding> {
    const [counts, top] = await Promise.all([
      this.pool.query<StandingRow>(
        `SELECT (SELECT COALESCE(sum(g.quantity), 0)::int FROM gifts g WHERE g.from_user_id = $1 AND ${COUNTED}) AS given,
                (SELECT count(DISTINCT g.to_user_id)::int FROM gifts g WHERE g.from_user_id = $1 AND ${COUNTED}) AS given_to,
                (SELECT count(*)::int FROM gifts g JOIN plus_gifts pg ON pg.gift_id = g.id WHERE g.from_user_id = $1 AND pg.state = 'given') AS plus_given,
                (SELECT count(DISTINCT g.from_user_id)::int FROM gifts g WHERE g.to_user_id = $1 AND ${HELD} AND ${COUNTED}) AS received_from`,
        [userId],
      ),
      this.pool.query<PersonColumns & { n: number }>(
        `SELECT p.id, p.username, p.display_name, p.profile_photo_key, p.selected_avatar_key, ${premiumUntilSql('p')} AS premium_until, x.n
           FROM (SELECT g.from_user_id, sum(g.quantity - g.sold)::int AS n, max(g.created_at) AS last FROM gifts g
                  WHERE g.to_user_id = $1 AND g.from_user_id IS NOT NULL AND ${HELD} AND ${COUNTED}
                  GROUP BY g.from_user_id) x
           JOIN users p ON p.id = x.from_user_id AND ${namedToSql('$2::uuid')}
          ORDER BY x.n DESC, x.last DESC, p.id
          LIMIT $3`,
        [userId, viewer, TOP_GIVERS],
      ),
    ]);
    const row = counts.rows[0]!;
    return {
      given: row.given,
      givenTo: row.given_to,
      plusGiven: row.plus_given,
      receivedFrom: row.received_from,
      topGivers: top.rows.flatMap((r) => {
        const person = personOf(r, publicUrl);
        return person ? [{ person, count: r.n }] : [];
      }),
    };
  }

  /** The icons they own, the one worn first, then the newest, each with who gave it where it came as a gift. */
  private async icons(userId: string, viewer: string | null, publicUrl: PublicUrl): Promise<CollectionList<CollectionIcon>> {
    const r = await this.pool.query<IconRow>(
      // worn as the profile shows it: equipped and not hidden (cosmetics/access.ts); an owned icon needs no premium.
      // The giver is the newest one of that item, as the profile names who gave what is worn.
      `SELECT i.sku, i.name, i.asset_key, (u.equipped_icon_sku = i.sku AND u.premium_icon_enabled) AS worn, count(*) OVER ()::int AS total,
              p.id, p.username, p.display_name, p.profile_photo_key, p.selected_avatar_key, ${premiumUntilSql('p')} AS premium_until
         FROM user_entitlements e
         JOIN shop_items i ON i.sku = e.sku AND i.category = 'icon'
         JOIN users u ON u.id = e.user_id
         LEFT JOIN LATERAL (
           SELECT g.from_user_id FROM gifts g
            WHERE g.to_user_id = e.user_id AND g.sku = e.sku
            ORDER BY g.created_at DESC
            LIMIT 1
         ) gift ON true
         LEFT JOIN users p ON p.id = gift.from_user_id AND ${namedToSql('$3::uuid')}
        WHERE e.user_id = $1
        ORDER BY worn DESC, e.acquired_at DESC, i.sku
        LIMIT $2`,
      [userId, COLLECTION_LIST_MAX, viewer],
    );
    return {
      items: r.rows.map((row) => ({
        sku: row.sku,
        name: row.name,
        assetUrl: cosmeticAssetUrl('icon', row.asset_key, publicUrl),
        worn: row.worn,
        giftedBy: personOf(row, publicUrl),
      })),
      total: r.rows[0]?.total ?? 0,
    };
  }

  /**
   * Gifts as items, newest first: those sent to them (`to`), or those they sent (`from`), each with the newest few
   * people at the other end, named as `viewer` may see them.
   */
  private async gifts(side: 'to' | 'from', userId: string, viewer: string | null, publicUrl: PublicUrl): Promise<CollectionList<CollectionGift>> {
    const mine = side === 'to' ? 'g.to_user_id' : 'g.from_user_id';
    const theirs = side === 'to' ? 'g.from_user_id' : 'g.to_user_id';
    // what they were given counts what they still hold; what they gave counts all of it
    const kept = side === 'to' ? ` AND ${HELD}` : '';
    const units = side === 'to' ? 'g.quantity - g.sold' : 'g.quantity';
    const r = await this.pool.query<GiftRow>(
      `SELECT g.sku, i.name, i.category, i.asset_key, sum(${units})::int AS n, max(g.created_at) AS last_at, count(*) OVER ()::int AS total
         FROM gifts g JOIN shop_items i ON i.sku = g.sku
        WHERE ${mine} = $1${kept}
        GROUP BY g.sku, i.name, i.category, i.asset_key
        ORDER BY last_at DESC, g.sku
        LIMIT $2`,
      [userId, COLLECTION_LIST_MAX],
    );
    const people = r.rows.length > 0 ? await this.people(mine, theirs, kept, userId, viewer, r.rows.map((g) => g.sku), publicUrl) : null;
    return {
      items: r.rows.map((g) => ({
        sku: g.sku,
        name: g.name,
        category: g.category,
        assetUrl: cosmeticAssetUrl(g.category, g.asset_key, publicUrl, g.sku),
        count: g.n,
        lastAt: g.last_at.toISOString(),
        people: people?.get(g.sku) ?? [],
      })),
      total: r.rows[0]?.total ?? 0,
    };
  }

  /** The newest people at the other end of each item, read in one statement for every item at once. */
  private async people(
    mine: string,
    theirs: string,
    kept: string,
    userId: string,
    viewer: string | null,
    skus: string[],
    publicUrl: PublicUrl,
  ): Promise<Map<string, Array<{ person: CollectionPerson | null; at: string }>>> {
    const r = await this.pool.query<PersonRow>(
      `SELECT x.sku, x.created_at AS at, p.id, p.username, p.display_name, p.profile_photo_key, p.selected_avatar_key,
              ${premiumUntilSql('p')} AS premium_until
         FROM unnest($2::text[]) AS s(sku)
         CROSS JOIN LATERAL (
           SELECT g.sku, g.created_at, ${theirs} AS other FROM gifts g
            WHERE ${mine} = $1 AND g.sku = s.sku${kept}
            ORDER BY g.created_at DESC
            LIMIT $3
         ) x
         LEFT JOIN users p ON p.id = x.other AND ${namedToSql('$4::uuid')}
        ORDER BY x.sku, x.created_at DESC`,
      [userId, skus, COLLECTION_PEOPLE_MAX, viewer],
    );
    const out = new Map<string, Array<{ person: CollectionPerson | null; at: string }>>();
    for (const row of r.rows) {
      const list = out.get(row.sku) ?? [];
      list.push({ person: personOf(row, publicUrl), at: row.at.toISOString() });
      out.set(row.sku, list);
    }
    return out;
  }
}
