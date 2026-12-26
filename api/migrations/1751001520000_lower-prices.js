/**
 * Lower prices (docs/money/hevalo-plus.md). Everything on sale for Zêr costs about half as much, the dear gifts far less,
 * so nothing in the shop is above 500 Zêr (€5), and what learning pays a member comes down with it.
 *
 * A row is moved only while it is at the price it shipped at, so a price an admin set is left as they set it; each move
 * is recorded in `shop_repricing` as its second step, so `down` puts back exactly what was there. Nobody's purchase or
 * balance changes: what was paid stays in the wallet ledger. The Zêr packs become 100, 300 and 500 without a bonus; the
 * larger ones are switched off, never deleted, so a receipt always finds the pack it names.
 *
 * The data is frozen here rather than read from the catalogues, because they will move on and this migration must keep
 * meaning what it meant (api/src/cosmetics/catalogue.test.ts checks that they agree today).
 */

/** [sku, the price before, the price after] */
export const LOWERED = [
  ['bg-card-keleha-hewlere', 200, 100], ['bg-card-pira-delal', 200, 100], ['bg-card-hewraman', 200, 100], ['bg-card-newroza-akre', 200, 100],
  ['bg-card-kone-res', 200, 100], ['bg-card-merga-nergizan', 150, 75], ['bg-card-zebesen-amede', 150, 75], ['bg-card-peze-zozanan', 150, 75],
  ['bg-card-zeytunen-efrine', 150, 75], ['bg-card-baxe-hinaran', 150, 75], ['bg-card-seva-gusterkan', 120, 50], ['bg-card-quling', 120, 50],
  ['bg-background-01', 150, 75], ['bg-made-hevalo', 120, 50], ['bg-background-02', 150, 75], ['bg-made-seva-zozanan', 150, 75], ['bg-background-03', 150, 75],
  ['bg-made-ezmane-sterkan', 150, 75], ['bg-background-04', 150, 75], ['bg-made-heyva-zivin', 150, 75], ['bg-background-05', 150, 75],
  ['bg-made-berfa-ciyayan', 150, 75], ['bg-background-06', 150, 75], ['bg-made-gola-sin', 120, 50], ['bg-background-07', 150, 75],
  ['bg-made-ronahiya-bakur', 200, 100], ['bg-background-08', 150, 75], ['bg-made-bin-erxewanan', 150, 75], ['bg-background-09', 150, 75],
  ['bg-made-berbang', 120, 50], ['bg-background-10', 150, 75], ['bg-made-mija-gulan', 120, 50], ['bg-background-11', 150, 75],
  ['bg-made-evara-zerin', 150, 75], ['bg-background-12', 150, 75], ['bg-made-agire-newroze', 150, 75], ['bg-background-13', 150, 75],
  ['bg-made-evara-sor', 120, 50], ['bg-background-14', 150, 75], ['bg-made-seva-sor', 150, 75], ['bg-background-15', 150, 75], ['bg-made-lalezar', 150, 75],
  ['bg-background-16', 150, 75], ['bg-made-zozan', 120, 50], ['bg-background-17', 150, 75], ['bg-made-bihar', 150, 75], ['bg-background-18', 150, 75],
  ['bg-made-daristana-seve', 150, 75], ['bg-background-19', 150, 75], ['bg-made-mij', 120, 50], ['bg-background-20', 150, 75], ['bg-made-newroz', 150, 75],
  ['bg-background-21', 150, 75], ['bg-made-kilima-sor', 200, 100], ['bg-background-22', 150, 75], ['bg-made-kilima-mor', 200, 100],
  ['bg-background-23', 150, 75], ['bg-made-kilima-zer', 200, 100], ['bg-background-24', 150, 75], ['bg-made-kilima-kesk', 200, 100],
  ['bg-background-25', 150, 75], ['bg-made-kilima-sin', 200, 100], ['bg-background-26', 150, 75], ['bg-made-kilima-gulan', 200, 100],
  ['bg-background-27', 150, 75], ['bg-made-kilima-seve', 200, 100], ['bg-background-28', 150, 75], ['bg-background-29', 150, 75],
  ['bg-background-30', 150, 75], ['bg-background-31', 150, 75], ['bg-background-32', 150, 75], ['bg-background-33', 150, 75], ['bg-background-34', 150, 75],
  ['bg-background-35', 150, 75], ['bg-background-36', 150, 75], ['bg-background-37', 150, 75], ['bg-background-38', 150, 75], ['bg-background-39', 150, 75],
  ['bg-background-40', 150, 75], ['bg-background-41', 150, 75], ['bg-background-42', 150, 75], ['bg-background-43', 150, 75], ['bg-background-44', 150, 75],
  ['bg-background-46', 150, 75], ['bg-background-47', 150, 75], ['bg-background-48', 150, 75], ['bg-background-49', 150, 75], ['bg-background-50', 150, 75],
  ['bg-background-51', 150, 75], ['bg-background-52', 150, 75], ['bg-background-53', 150, 75], ['frame-made-lale', 250, 150], ['frame-made-genim', 250, 150],
  ['frame-made-kilim', 350, 200], ['frame-made-roj', 600, 400], ['frame-made-sev', 450, 250], ['frame-made-newroz', 600, 400], ['frame-made-bihar', 250, 150],
  ['frame-made-gul', 250, 150], ['frame-made-binefs', 350, 200], ['frame-made-nergiz', 250, 150], ['frame-made-behiv', 450, 250],
  ['frame-made-ask', 350, 200], ['frame-made-rovi', 350, 200], ['frame-made-mar', 450, 250], ['frame-made-bask-spi', 450, 250],
  ['frame-made-bask-res', 450, 250], ['frame-made-sterkan', 450, 250], ['frame-made-ronahiya-bakur', 600, 400], ['frame-made-dem', 350, 200],
  ['frame-made-efsun', 450, 250], ['frame-made-res', 450, 250], ['frame-made-neqs', 350, 200], ['frame-made-zerin', 600, 400], ['frame-made-nisan', 250, 150],
  ['frame-made-wene', 250, 150], ['frame-made-tari', 450, 250], ['frame-made-ziv', 450, 250], ['frame-made-stiri', 450, 250], ['frame-made-dukel', 350, 200],
  ['frame-made-rojgirtin', 600, 400], ['gift-gul', 25, 15], ['gift-nergiz', 50, 20], ['gift-kevok', 50, 25], ['gift-sosin', 100, 30], ['gift-pisik', 150, 40],
  ['gift-kew', 300, 50], ['gift-semawer', 300, 60], ['gift-def', 400, 75], ['gift-deste-gul', 500, 100], ['gift-sterk', 500, 100], ['gift-kelek', 800, 120],
  ['gift-saz', 1000, 140], ['gift-ask', 1000, 140], ['gift-keskesor', 1200, 150], ['gift-pezkovi', 1500, 160], ['gift-belem', 2000, 180],
  ['gift-pet', 2000, 200], ['gift-hesp', 2500, 200], ['gift-kon', 3000, 220], ['gift-mal', 5000, 250], ['gift-kawa', 5000, 250], ['gift-sahmaran', 7500, 300],
  ['gift-gemi', 10000, 300], ['gift-kosk', 15000, 350], ['gift-heyv', 20000, 425], ['gift-keleh', 30000, 450], ['gift-roj', 50000, 475],
  ['gift-kadiz', 100000, 500], ['gift-sev-mexek', 100, 30], ['icon-accessoire-icon-01', 200, 100], ['icon-made-hinar', 200, 100],
  ['icon-accessoire-icon-02', 200, 100], ['icon-made-roj', 150, 75], ['icon-accessoire-icon-03', 200, 100], ['icon-made-ciya', 150, 75],
  ['icon-accessoire-icon-04', 200, 100], ['icon-made-lale', 200, 100], ['icon-accessoire-icon-05', 200, 100], ['icon-made-laleya-mor', 200, 100],
  ['icon-made-ask', 250, 150], ['icon-accessoire-icon-07', 200, 100], ['icon-made-sterk', 150, 75], ['icon-accessoire-icon-08', 200, 100],
  ['icon-made-caydan', 250, 150], ['icon-accessoire-icon-09', 200, 100], ['icon-made-saz', 250, 150], ['icon-accessoire-icon-10', 200, 100],
  ['icon-made-kevok', 200, 100], ['icon-accessoire-icon-11', 200, 100], ['icon-made-genim', 200, 100], ['icon-accessoire-icon-12', 200, 100],
  ['icon-made-kilim', 200, 100], ['icon-accessoire-icon-13', 200, 100], ['icon-made-pet', 200, 100], ['icon-accessoire-icon-14', 200, 100],
  ['icon-made-heyv', 150, 75], ['icon-accessoire-icon-15', 200, 100], ['icon-made-kerosk', 200, 100], ['icon-accessoire-icon-16', 200, 100],
  ['icon-made-rovi', 250, 150], ['icon-accessoire-icon-17', 200, 100], ['icon-made-pisik-cizme', 250, 150], ['icon-accessoire-icon-18', 200, 100],
  ['icon-made-pisik-qurdele', 200, 100], ['icon-made-werdek', 150, 75], ['icon-made-hirc', 200, 100], ['icon-made-hirca-spi', 150, 75],
  ['icon-made-celek', 200, 100], ['icon-made-mirisk', 200, 100], ['icon-made-kiwi', 150, 75], ['sticker-kevok', 20, 10], ['sticker-lale', 20, 10],
  ['sticker-piyan', 20, 10], ['sticker-hinar', 50, 25], ['sticker-roj', 50, 25], ['sticker-saz', 50, 25], ['sticker-ask', 150, 75], ['sticker-pet', 150, 75],
  ['sticker-heyv', 150, 75], ['tag-heval', 100, 50], ['tag_kurdish', 250, 125], ['tag-xwendekar', 100, 50], ['tag-rewi', 100, 50], ['tag-gundi', 100, 50],
  ['tag-baxcevan', 100, 50], ['tag-dilovan', 150, 75], ['tag-mevanperwer', 150, 75], ['tag-ciyayi', 150, 75], ['tag-roja-nu', 150, 75],
  ['tag-sterknas', 150, 75], ['tag-dengbej', 200, 100], ['tag-helbestvan', 200, 100],
];

/** [bundle, the price before, the price after] */
export const BUNDLES = [
  ['gund', 375, 210],
  ['baxce', 400, 220],
  ['zagros', 450, 240],
  ['cayxane', 500, 290],
  ['seva-sterkan', 600, 350],
  ['newroz', 650, 380],
];

/** [rule, the Zêr before, the Zêr after]; a rule's daily cap comes down by the same share. */
export const EARN_RULES = [
  ['tournament_win', 125, 25],
  ['league_promotion', 25, 5],
  ['perfect_lesson', 15, 3],
  ['achievement_milestone', 40, 8],
];

/** What the Newroz event's quests and its end pay: [before, after] (api/content/events/newroz.json). */
export const NEWROZ = [
  [75, 15],
  [100, 20],
  [175, 35],
  [250, 50],
];

/** The pack the stores gain and the ones no longer sold, at the Zêr each lands. */
export const NEW_PACK = ['app.hevalo.zer.300', 300];
export const PACKS_OFF = ['app.hevalo.zer.1100', 'app.hevalo.zer.2400', 'app.hevalo.zer.6500'];

const repriceEvents = async (db, pairs) => {
  const to = (reward) => {
    const pair = pairs.find(([from]) => from === reward?.zer);
    return pair ? { ...reward, zer: pair[1] } : reward;
  };
  const { rows } = await db.query(`SELECT id, quests, rewards FROM events WHERE key LIKE 'newroz-%' FOR UPDATE`);
  for (const event of rows) {
    const quests = event.quests.map((quest) => (quest.reward ? { ...quest, reward: to(quest.reward) } : quest));
    await db.query(`UPDATE events SET quests = $2, rewards = $3 WHERE id = $1`, [event.id, JSON.stringify(quests), JSON.stringify(to(event.rewards))]);
  }
};

export const up = async (pgm) => {
  const db = pgm.db;
  await db.query(`
    ALTER TABLE shop_repricing
      ADD COLUMN step smallint NOT NULL DEFAULT 1,
      DROP CONSTRAINT shop_repricing_pkey,
      ADD PRIMARY KEY (sku, step)`);
  for (const [sku, from, to] of LOWERED) {
    await db.query(
      `WITH moved AS (UPDATE shop_items SET price = $3 WHERE sku = $1 AND price = $2 AND currency = 'zer' RETURNING sku)
       INSERT INTO shop_repricing (sku, step, before, after) SELECT sku, 2, $2, $3 FROM moved`,
      [sku, from, to],
    );
  }
  for (const [id, from, to] of BUNDLES) await db.query(`UPDATE shop_bundles SET price = $3, updated_at = now() WHERE id = $1 AND price = $2`, [id, from, to]);
  for (const [key, from, to] of EARN_RULES) await db.query(`UPDATE earn_rules SET amount = $3, daily_cap = daily_cap / 5, updated_at = now() WHERE key = $1 AND amount = $2`, [key, from, to]);
  await repriceEvents(db, NEWROZ);
  await db.query(
    `INSERT INTO zer_packs (platform, product_id, zer, active) SELECT p, $1, $2, true FROM unnest(ARRAY['apple', 'google']) p ON CONFLICT DO NOTHING`,
    NEW_PACK,
  );
  await db.query(`UPDATE zer_packs SET active = false WHERE product_id = ANY($1)`, [PACKS_OFF]);
};

/** Puts back the prices this moved, leaving any an admin changed since. */
export const down = async (pgm) => {
  const db = pgm.db;
  await db.query(`UPDATE shop_items i SET price = r.before FROM shop_repricing r WHERE r.step = 2 AND r.sku = i.sku AND i.price = r.after`);
  await db.query(`DELETE FROM shop_repricing WHERE step = 2`);
  await db.query(`
    ALTER TABLE shop_repricing
      DROP CONSTRAINT shop_repricing_pkey,
      DROP COLUMN step,
      ADD PRIMARY KEY (sku)`);
  for (const [id, from, to] of BUNDLES) await db.query(`UPDATE shop_bundles SET price = $2, updated_at = now() WHERE id = $1 AND price = $3`, [id, from, to]);
  for (const [key, from, to] of EARN_RULES) await db.query(`UPDATE earn_rules SET amount = $2, daily_cap = daily_cap * 5, updated_at = now() WHERE key = $1 AND amount = $3`, [key, from, to]);
  await repriceEvents(db, NEWROZ.map(([from, to]) => [to, from]));
  await db.query(`UPDATE zer_packs SET active = true WHERE product_id = ANY($1)`, [PACKS_OFF]);
  await db.query(`UPDATE zer_packs SET active = false WHERE product_id = $1`, [NEW_PACK[0]]);
};
