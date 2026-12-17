/**
 * The Zagrosian mark for the credit: the company's four-pointed star, drawn white in a black tile as the company shows
 * it beside its name. It is inline SVG data rather than a file in `public/` so it costs no request and needs no
 * `img-src` exception in the published dictionary. Both the app's footer and the dictionary's generated one read it
 * from here.
 */

export const ZAGROSIAN_URL = 'https://zagrosian.com';

/** Taller than it is wide; keep the ratio when sizing it. */
export const ZAGROSIAN_VIEWBOX = '0 0 660 952';

/** The star's outline, as the company draws it. */
export const ZAGROSIAN_MARK =
  'M660 497.2C660 593.7 636 573.6 560.7 597.4A350 374 0 0 0 322.8 855.9C312.6 895 314.3 952 268.1 952C218.4 952 225 892.7 225 857.3L225 497.1C225 482.9 227 455.7 211.1 472.4L117.9 570C111.9 576.2 107 581 98.3 581L74.4 581C16.4 581 0 570.1 0 506.6L0 454.8C0 358.3 24 378.4 99.3 354.6A350 374 0 0 0 337.2 96.1C347.4 57 345.7 0 391.9 0C441.6 0 435 59.3 435 94.7L435 454.9C435 469.1 433 496.3 448.9 479.6L542.1 382C548.1 375.8 553 371 561.7 371L585.6 371C643.6 371 660 381.9 660 445.4L660 497.2Z';
