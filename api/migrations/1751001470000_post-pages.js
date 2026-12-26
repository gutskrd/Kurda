/**
 * How many pages a text is written over. Its words are one body with a break between two pages and its paper holds what
 * is on each (shared post-pages.ts); the count stands beside them so a wall of posts need not read either to know it.
 */
export const up = (pgm) => {
  pgm.addColumns('library_posts', {
    pages: { type: 'smallint', notNull: true, default: 1, check: 'pages BETWEEN 1 AND 30' },
  });
};

export const down = (pgm) => {
  pgm.dropColumns('library_posts', ['pages']);
};
