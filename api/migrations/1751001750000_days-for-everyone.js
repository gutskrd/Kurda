/**
 * Home shows known grown-ups a day of somebody they do not follow now and then (src/feed/dayPlan.ts), and once a minute reads the
 * newest of those shared with everyone. Without an index it would read every day there is, and those kept in memories.
 */
export const up = (pgm) => {
  pgm.createIndex('roj_items', [{ name: 'expires_at', sort: 'DESC' }], { name: 'roj_items_everyone_idx', where: "audience = 'everyone' AND status = 'published'" });
};

export const down = (pgm) => {
  pgm.dropIndex('roj_items', 'expires_at', { name: 'roj_items_everyone_idx' });
};
