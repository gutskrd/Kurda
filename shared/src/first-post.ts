/**
 * A newcomer's first post: the words a reader can answer it with in one tap, in the Kurdish they are learning, and how
 * long it may stay unanswered before a named person at Hevalo answers it. Shared by the server, the phone and the console.
 */

/** How long a post still counts as its author's first, for the line that asks readers to answer it. */
export const FIRST_POST_DAYS = 14;
/** After this long with nobody's answer, the post waits in the console for a person. */
export const FIRST_POST_QUIET_HOURS = 6;
/** Once this many others have answered, readers are no longer asked to. */
export const FIRST_POST_ANSWERS = 3;

export interface WarmWord {
  key: 'welcome' | 'hands' | 'lovely';
  kmr: string;
  ckb: string;
}

/** Short, said every day, and right for any post; each app shows their meaning beside them. */
export const WARM_WORDS: readonly WarmWord[] = [
  { key: 'welcome', kmr: 'Bi xêr hatî!', ckb: 'بەخێر بێیت!' },
  { key: 'hands', kmr: 'Destê te sax be!', ckb: 'دەستت خۆش بێت!' },
  { key: 'lovely', kmr: 'Çiqas xweş e!', ckb: 'چەند خۆشە!' },
];

/** A first post nobody has answered, as the console lists it. */
export interface QuietFirstPost {
  id: string;
  author: { id: string; username: string; displayName: string | null; avatarUrl: string | null };
  kind: string;
  title: string | null;
  /** The start of its words; '' for a post that is only pictures. */
  excerpt: string;
  pictures: number;
  postedAt: string;
}

export interface QuietFirstPosts {
  posts: QuietFirstPost[];
  total: number;
}
