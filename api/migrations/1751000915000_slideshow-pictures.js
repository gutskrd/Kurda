/**
 * A written post's pictures become a slideshow: ten for everyone, thirty for someone with Hevalo+ when they post it
 * (`@kurda/shared` SLIDESHOW_MAX_PICTURES), which the service holds to. A picture moderation took down stays on its post,
 * out of sight, for the appeal and the record, so a post can hold a few more rows than it shows; the position check
 * only bounds that.
 */

export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE library_post_media DROP CONSTRAINT library_post_media_position_check;
    ALTER TABLE library_post_media ADD CONSTRAINT library_post_media_position_check CHECK (position BETWEEN 0 AND 99);
  `);
};

export const down = (pgm) => {
  // a slideshow longer than four keeps its first four, as the older shape held
  pgm.sql(`
    DELETE FROM library_post_media WHERE position > 3;
    ALTER TABLE library_post_media DROP CONSTRAINT library_post_media_position_check;
    ALTER TABLE library_post_media ADD CONSTRAINT library_post_media_position_check CHECK (position BETWEEN 0 AND 3);
  `);
};
