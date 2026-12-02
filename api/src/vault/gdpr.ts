/**
 * The gift vault in a person's data export: every sale they made, oldest first, with what it paid and the rate, and for
 * each gift it took from, when that gift came, how many of it went and what its giver had paid for one.
 */
import type pg from 'pg';

type Executor = Pick<pg.Pool, 'query'>;

interface SaleRow {
  id: string;
  sku: string;
  item: string;
  units: number;
  zer: number;
  rate: string;
  created_at: Date;
  gifts: Array<{ receivedAt: string; units: number; unitPrice: number; zer: number }>;
}

export async function exportVault(db: Executor, userId: string): Promise<{ sales: unknown[] }> {
  const rows = await db.query<SaleRow>(
    `SELECT s.id, s.sku, i.name AS item, s.units, s.zer, s.rate, s.created_at,
            COALESCE((SELECT json_agg(json_build_object('receivedAt', g.created_at, 'units', x.units, 'unitPrice', x.unit_price, 'zer', x.zer)
                                      ORDER BY g.created_at, g.id)
                        FROM vault_sale_items x JOIN gifts g ON g.id = x.gift_id WHERE x.sale_id = s.id), '[]'::json) AS gifts
       FROM vault_sales s JOIN shop_items i ON i.sku = s.sku
      WHERE s.user_id = $1
      ORDER BY s.created_at, s.id`,
    [userId],
  );
  return {
    sales: rows.rows.map((r) => ({
      sku: r.sku,
      item: r.item,
      units: r.units,
      zer: r.zer,
      rate: Number(r.rate),
      soldAt: r.created_at,
      gifts: r.gifts,
    })),
  };
}
