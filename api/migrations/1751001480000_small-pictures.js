/**
 * A posted picture has a small copy beside it in the bucket for the places that show it small (media/small-picture.ts).
 * `small_bytes` is that copy's size: null until it is made, 0 where the picture is small enough to need none. The index
 * holds only the pictures still waiting for theirs.
 */
export const up = (pgm) => {
  pgm.addColumns('media_uploads', { small_bytes: { type: 'integer', check: 'small_bytes >= 0' } });
  pgm.createIndex('media_uploads', 'created_at', {
    name: 'media_uploads_small_due_idx',
    where: `small_bytes IS NULL AND kind = 'image-post' AND scan_status = 'cleared'`,
  });
};

export const down = (pgm) => {
  pgm.dropIndex('media_uploads', 'created_at', { name: 'media_uploads_small_due_idx' });
  pgm.dropColumns('media_uploads', ['small_bytes']);
};
