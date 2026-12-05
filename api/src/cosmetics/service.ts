import type pg from 'pg';
import { KURDISH_TAG_SKU, isPlusOnly } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { isPremiumActive, premiumUntilSql } from './access.js';
import { avatarRequiresPremium, isValidAvatarKey } from './avatars.js';
import { wornOverSql } from './royal-take-off.js';

interface AccessRow {
  category: string;
  active: boolean;
  premium_only: boolean;
  asset_key: string | null;
  owned: boolean;
  premium_until: Date | null;
}

/**
 * Equipping cosmetics and favourites. The client sends only a SKU, key or post id; the server resolves it and
 * checks category and entitlement or premium access, using the shop and library tables.
 */
export class CosmeticsService {
  constructor(private readonly pool: pg.Pool) {}

  /**
   * Selects a default avatar, or clears it with null; the uploaded photo is untouched. Premium-gated avatars need
   * active premium; default-01 is always allowed.
   */
  async equipAvatar(userId: string, key: string | null, now: Date = new Date()): Promise<void> {
    if (key !== null) {
      if (!isValidAvatarKey(key)) {
        throw new AppError('BAD_AVATAR', 400, 'unknown avatar');
      }
      if (avatarRequiresPremium(key)) {
        const res = await this.pool.query<{ premium_until: Date | null }>(
          `SELECT ${premiumUntilSql('users')} AS premium_until FROM users WHERE id = $1`,
          [userId],
        );
        if (!isPremiumActive(res.rows[0]?.premium_until ?? null, now)) {
          throw new AppError('NO_ACCESS', 403, 'this avatar requires premium');
        }
      }
    }
    await this.pool.query(`UPDATE users SET selected_avatar_key = $2 WHERE id = $1`, [userId, key]);
  }

  private async accessInfo(userId: string, sku: string): Promise<AccessRow | null> {
    const res = await this.pool.query<AccessRow>(
      `SELECT i.category, i.active, i.premium_only, i.asset_key,
              (e.user_id IS NOT NULL) AS owned,
              u.premium_until
         FROM shop_items i
         CROSS JOIN (SELECT ${premiumUntilSql('users')} AS premium_until FROM users WHERE id = $1) u
         LEFT JOIN user_entitlements e ON e.user_id = $1 AND e.sku = i.sku
        WHERE i.sku = $2`,
      [userId, sku],
    );
    return res.rows[0] ?? null;
  }

  /** Equips a background, icon, frame or tag, or clears it: checks the category, then ownership or premium access to an item on sale. */
  private async equipCosmetic(
    userId: string,
    column: 'equipped_background_sku' | 'equipped_icon_sku' | 'equipped_frame_sku' | 'equipped_tag_sku',
    expectedCategory: 'background' | 'icon' | 'frame' | 'tag',
    sku: string | null,
    now: Date,
  ): Promise<void> {
    if (sku === null) {
      await this.pool.query(`UPDATE users SET ${column} = NULL, royal_worn_over = ${wornOverSql(expectedCategory, false)} WHERE id = $1`, [userId]);
      return;
    }
    const info = await this.accessInfo(userId, sku);
    if (!info) throw new AppError('ITEM_NOT_FOUND', 404, 'no such item');
    if (info.category !== expectedCategory) throw new AppError('WRONG_CATEGORY', 400, `not a ${expectedCategory}`);
    // the Kurdish tag is a main tag, shown by its own rules (tags/service.ts), not a word worn by the name
    if (sku === KURDISH_TAG_SKU) throw new AppError('WRONG_CATEGORY', 400, 'not a word tag');
    // the royal set is worn on membership alone, never on ownership (hasAccess)
    const royal = isPlusOnly(sku);
    // out of the shop is out of reach — unless it is already yours (see hasAccess)
    if (!info.active && (royal || !info.owned)) throw new AppError('ITEM_UNAVAILABLE', 409, 'item is not available');
    const member = isPremiumActive(info.premium_until, now);
    const access = royal ? member : info.owned || (info.premium_only && member);
    if (!access) throw new AppError('NO_ACCESS', 403, 'you do not have access to this item');
    // FK (→ shop_items) guarantees the SKU exists at write time. A royal piece remembers what it went on over, for
    // when membership ends (royal-take-off.ts).
    await this.pool.query(`UPDATE users SET ${column} = $2, royal_worn_over = ${wornOverSql(expectedCategory, royal)} WHERE id = $1`, [userId, sku]);
  }

  equipBackground(userId: string, sku: string | null, now: Date = new Date()): Promise<void> {
    return this.equipCosmetic(userId, 'equipped_background_sku', 'background', sku, now);
  }
  equipIcon(userId: string, sku: string | null, now: Date = new Date()): Promise<void> {
    return this.equipCosmetic(userId, 'equipped_icon_sku', 'icon', sku, now);
  }
  /**
   * A frame around the avatar: a season frame granted while game ranks ran, a shop frame bought or given, or the crown
   * ring, worn while a member.
   */
  equipFrame(userId: string, sku: string | null, now: Date = new Date()): Promise<void> {
    return this.equipCosmetic(userId, 'equipped_frame_sku', 'frame', sku, now);
  }

  /** A word tag worn by the name (shared shop-tags.ts): an owned one, or the Hevalo+ tag while a member, one at a time. */
  equipTag(userId: string, sku: string | null, now: Date = new Date()): Promise<void> {
    return this.equipCosmetic(userId, 'equipped_tag_sku', 'tag', sku, now);
  }

  /** Shows or hides the equipped premium icon; it still renders only when the viewer has access. */
  async setIconVisibility(userId: string, enabled: boolean): Promise<void> {
    await this.pool.query(`UPDATE users SET premium_icon_enabled = $2 WHERE id = $1`, [userId, enabled]);
  }

  /** Sets or clears a favourite poem or story, after checking the post exists, has that type and is public. */
  async setFavorite(userId: string, kind: 'poem' | 'story', postId: string | null): Promise<void> {
    const column = kind === 'poem' ? 'favorite_poem_id' : 'favorite_story_id';
    if (postId === null) {
      await this.pool.query(`UPDATE users SET ${column} = NULL WHERE id = $1`, [userId]);
      return;
    }
    const res = await this.pool.query<{ type: string; status: string }>(
      `SELECT type, status FROM library_posts WHERE id = $1`,
      [postId],
    );
    const post = res.rows[0];
    if (!post) throw new AppError('NOT_FOUND', 404, 'no such post');
    if (post.type !== kind) throw new AppError('WRONG_TYPE', 400, `that post is not a ${kind}`);
    if (post.status !== 'published') throw new AppError('NOT_AVAILABLE', 409, 'that post is not published');
    await this.pool.query(`UPDATE users SET ${column} = $2 WHERE id = $1`, [userId, postId]);
  }
}
