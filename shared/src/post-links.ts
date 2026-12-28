/**
 * Links to a post on the wall, or to somebody's day, inside a chat message: a share sends one to a friend, and the apps
 * read it back to show a card that opens it. What it leads to is read by each reader's own right (`GET /chat/shared`), so
 * passing one on opens it to nobody. Only Hevalo's own paths with an id are read, with our origin or none, so a link
 * that merely looks alike on another site stays plain text.
 */

/** A written post (`library`), a picture post (`image`), as the wall names them, or somebody's day. */
export type PostLinkType = 'library' | 'image' | 'day';

export interface PostLink {
  type: PostLinkType;
  id: string;
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
// One whole word of the message: the link, nothing glued to either end.
const LINK_RE = new RegExp(String.raw`^(?:https://(?:www\.)?hevalo\.app)?/app/(library|dimen|day)/(${UUID})/?$`, 'i');

/** What a link's path calls each of them. */
const NAMED: Readonly<Record<PostLinkType, string>> = { library: 'library', image: 'dimen', day: 'day' };
const TYPE_OF = Object.fromEntries(Object.entries(NAMED).map(([type, name]) => [name, type])) as Readonly<Record<string, PostLinkType>>;

/** The in-app path of a post or a day, the one its share link carries. */
export function postLinkPath(link: PostLink): string {
  return `/app/${NAMED[link.type]}/${link.id}`;
}

/** A message about a post: its link first, and then what the writer says of it (`answers` in `postLinkOf`). */
export const aboutPost = (url: string, words: string): string => (words ? `${url}\n${words}` : url);

/**
 * The first such link in a message, with the sender’s other words beside it, or null when there is none. The words answer
 * the post where the link stands before them; before the link they are only the post's own first line, sent along with it.
 */
export function postLinkOf(text: string | null | undefined): { link: PostLink; rest: string; answers: boolean } | null {
  if (!text) return null;
  let link: PostLink | null = null;
  let before = false;
  const kept: string[] = [];
  for (const part of text.split(/(\s+)/)) {
    const m: RegExpExecArray | null = link ? null : LINK_RE.exec(part);
    if (m) {
      link = { type: TYPE_OF[m[1]!.toLowerCase()]!, id: m[2]!.toLowerCase() };
      before = kept.some((said) => said.trim() !== '');
    } else kept.push(part);
  }
  if (!link) return null;
  const rest = kept.join('').trim();
  return { link, rest, answers: rest !== '' && !before };
}
