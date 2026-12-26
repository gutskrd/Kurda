/**
 * What a written post is about: up to three tags from the shared list (shared post-tags.ts), kept as plain words so the
 * list can grow without a migration. The index finds the newest posts with one tag among all of them.
 */
export const up = (pgm) => {
  pgm.addColumns('library_posts', {
    tags: { type: 'text[]', notNull: true, default: '{}', check: 'cardinality(tags) <= 3' },
  });
  pgm.createIndex('library_posts', 'tags', { name: 'library_posts_tags_idx', method: 'gin', where: `status = 'published' AND tags <> '{}'` });
};

export const down = (pgm) => {
  pgm.dropColumns('library_posts', ['tags']);
};
