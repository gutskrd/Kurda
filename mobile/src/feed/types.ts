import { drawnOn, type FeedImage, type LetterDecor, type MakerVoice, type Mention, type PostGifts, type PostPollView, type PostQuoteView, type PostReactionsView, type PostTag, type PostVoice, type ReplyRule, type RojSign } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';

/**
 * What the wall is made of, in the app's own words: the same two halves as the web app, what people write and
 * what they picture. The database names (`story`, `poem`, `image`, `meme`) are mapped to reader-facing words here
 * only.
 *
 * This mirrors `web/src/feed/postKinds.ts` key for key. It is a copy because the two apps key their catalogues
 * with different union types, and a shared module would have to be generic over both; if a third app needs it,
 * move the shape into `shared/` with the key type as a parameter.
 */

export type FeedSection = 'all' | 'gotin' | 'dimen';

export interface KindOption {
  /** What the API is asked for. */
  key: string;
  /** Looked up at render time, so it follows the chosen language. */
  labelKey: TranslationKey;
}

/** The kinds of pictures. Writing has none to choose from: what a post is about, a poem among it, is said by its tags. */
export const DIMEN_KINDS: readonly KindOption[] = [
  { key: 'wene', labelKey: 'civak.kind.photo' },
  { key: 'mim', labelKey: 'civak.kind.meme' },
];

/**
 * The two halves, plus everything. Nothing here carries its own words: Gotin and Dîmen are Kurdish, and Kurdish
 * is one of the app's languages, so a German reader gets "Texte" and "Bilder" and a Kurmancî reader "Gotin" and
 * "Dîmen".
 */
export const SECTIONS: ReadonlyArray<{
  key: FeedSection;
  labelKey: TranslationKey;
  kinds: readonly KindOption[];
}> = [
  { key: 'all', labelKey: 'civak.filter.everything', kinds: [] },
  { key: 'gotin', labelKey: 'civak.section.writing', kinds: [] },
  { key: 'dimen', labelKey: 'civak.section.pictures', kinds: DIMEN_KINDS },
];

/** A half of the wall named by a link or the menu; anything else is the whole wall. */
export function asSection(value: unknown): FeedSection {
  return value === 'gotin' || value === 'dimen' ? value : 'all';
}

/** What a post is, for somebody who hears it instead of seeing it; on the page itself it needs no word. */
export function spokenKind(item: FeedItem): TranslationKey {
  if (voiceAlone(item)) return 'voice.name';
  return item.kind === 'image' ? 'civak.kind.photo' : item.kind === 'meme' ? 'civak.kind.meme' : 'chat.preview.post';
}

/**
 * A kind is only valid inside its own half; switching from Gotin to Dîmen with `helbest` selected would be a
 * contradiction, so the kind is dropped.
 */
export function kindWithin(section: FeedSection, kind: string | null): string | null {
  if (!kind || kind === 'all') return null;
  const allowed = SECTIONS.find((s) => s.key === section)?.kinds ?? [];
  return allowed.some((k) => k.key === kind) ? kind : null;
}

/** Who wrote it, as the wall needs them. */
export interface FeedAuthor {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  /** Set while the account is suspended or banned and what it shared was kept: the byline says so and opens nothing. */
  unavailable?: true;
  /** Set while they are a Hevalo+ member: the seal stands after their name. */
  member?: true;
  /** While they have a day the reader may open. */
  day?: RojSign;
}

/** What the wall has done with a post, and whether you are one of them. */
export interface PostEngagement extends PostReactionsView {
  /** kept in the reader's Saved */
  bookmarked: boolean;
  /** how many passed it on to their friends, and whether the reader did */
  reposts: number;
  reposted: boolean;
}

export const NO_ENGAGEMENT: PostEngagement = { reaction: null, reactionFace: null, reacted: { count: 0, latest: [] }, bookmarked: false, reposts: 0, reposted: false };

/** One card on the wall (GET /feed). */
export interface FeedItem {
  /** Unique across both source tables. */
  key: string;
  targetType: 'library' | 'image';
  id: string;
  kind: string;
  author: FeedAuthor;
  /** The others who made it with its author, in the order they joined; absent for one person's post. */
  makers?: FeedAuthor[];
  title: string | null;
  excerpt: string | null;
  /** How many pages its text is written over, where there is more than one; `excerpt` is of the first. */
  pages?: number;
  /** The people its words call; absent where they call nobody. */
  mentions?: Mention[];
  /** What it is about; absent where it has no tags. */
  tags?: PostTag[];
  /** The first picture, for apps from before posts had several. */
  imageUrl: string | null;
  /** The first picture's alt text; older APIs leave it out. */
  imageAlt?: string | null;
  /** Every picture others may see, in order, the post's slideshow; older APIs leave it out and `imageUrl` stands in. */
  images?: FeedImage[];
  /** Marked as a meme. */
  meme?: boolean;
  href: string;
  /** Its author is new and this is the first thing they share; never said to the author. */
  firstPost?: true;
  /** On Home: the reader's friends who passed it on, the latest first, a few of them, and how many there are. */
  repostedBy?: { people: FeedAuthor[]; count: number };
  viewCount: number;
  commentCount: number;
  engagement: PostEngagement;
  /** The gifts given onto it, as this reader may see who gave them; older APIs leave it out. */
  gifts?: PostGifts;
  at: string;
  /** Your own post while its pictures wait for a person: nobody else sees it until then. */
  review?: 'held';
  /** The paper, face and drawing a written post is on; null when plain, and absent from an older API. */
  decor?: LetterDecor | null;
  /** Who may reply to it; an older API leaves these four out, which reads as open to anyone with nothing more. */
  replyRule?: ReplyRule;
  /** Whether this reader may reply to it. */
  canReply?: boolean;
  /** Its writer is a friend, so the reader may write to them about it. */
  mayWrite?: true;
  poll?: PostPollView | null;
  /** Its writer's voice; absent where it has none, and from an older API. */
  voice?: PostVoice | null;
  /** On a post made together, what each who spoke on it says, in the order they are heard. */
  voices?: MakerVoice[];
  /** The post it quotes, as a small card under it. */
  quoted?: PostQuoteView | null;
}

/** A card's pictures. Older APIs send only `imageUrl`, which stands in as one picture without description or size. */
export function feedImages(item: Pick<FeedItem, 'images' | 'imageUrl' | 'imageAlt'>): FeedImage[] {
  if (item.images && item.images.length > 0) return item.images;
  return item.imageUrl ? [{ url: item.imageUrl, alt: item.imageAlt ?? null, width: null, height: null }] : [];
}

/** Whether anybody speaks on it. */
export const hasVoice = (item: Pick<FeedItem, 'voice' | 'voices'>): boolean => !!item.voice || !!item.voices?.length;

/** Whether what is said is all a post has, so that it stands on the paper itself. */
export function voiceAlone(item: FeedItem): boolean {
  return hasVoice(item) && feedImages(item).length === 0 && !item.title && !item.excerpt && !item.pages && !drawnOn(item.decor) && !item.poll && !item.quoted;
}
