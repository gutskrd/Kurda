/**
 * The tags a post can carry: what it is about, up to three, from one short list. Each has its own picture and a word in
 * every language, so a tag finds posts in all of them, needs no reading, and leaves nothing to spell or to misuse. A post
 * written as a poem is found under Poems without carrying the tag.
 */
export const POST_TAGS = [
  'question', 'language', 'newroz', 'celebration', 'meetup', 'poem', 'music',
  'food', 'family', 'culture', 'clothes', 'history', 'art', 'books', 'humour',
  'nature', 'mountains', 'village', 'animals', 'travel', 'sport',
] as const;
export type PostTag = (typeof POST_TAGS)[number];

/** Those only a known adult can use and find: a post that asks people to meet is no matter for a child. */
export const ADULT_TAGS: readonly PostTag[] = ['meetup'];

/** The tags offered to somebody. */
export const postTagsFor = (knownAdult: boolean): readonly PostTag[] => (knownAdult ? POST_TAGS : EVERYONES);
const EVERYONES: readonly PostTag[] = POST_TAGS.filter((tag) => !ADULT_TAGS.includes(tag));

/** The most tags one post carries: enough to say what it is about, too few to be everywhere. */
export const POST_TAGS_MAX = 3;

export function isPostTag(value: unknown): value is PostTag {
  return typeof value === 'string' && (POST_TAGS as readonly string[]).includes(value);
}

/** Tags as they are kept: known ones, each once, in the order they were chosen, no more than a post may carry. */
export function cleanPostTags(value: unknown): PostTag[] {
  return Array.isArray(value) ? [...new Set(value.filter(isPostTag))].slice(0, POST_TAGS_MAX) : [];
}
