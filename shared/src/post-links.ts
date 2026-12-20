/**
 * Links to a post on the wall inside a chat message: the share sheet sends a post to a friend as its title and link, and
 * both apps read the link back to show the post as a card that opens it. Only Hevalo's own post paths with a post id
 * are read, with our origin or none, so a link that merely looks alike on another site stays plain text.
 */

/** A written post (`library`) or a picture post (`image`), as the wall names them. */
export type PostLinkType = 'library' | 'image';

export interface PostLink {
  type: PostLinkType;
  id: string;
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
// One whole word of the message: the link, nothing glued to either end.
const LINK_RE = new RegExp(String.raw`^(?:https://(?:www\.)?hevalo\.app)?/app/(library|dimen)/(${UUID})/?$`, 'i');

/** The in-app path of a post, the one its share link carries. */
export function postLinkPath(link: PostLink): string {
  return `/app/${link.type === 'library' ? 'library' : 'dimen'}/${link.id}`;
}

/** The first post link in a message, with the sender’s other words beside it, or null when there is none. */
export function postLinkOf(text: string | null | undefined): { link: PostLink; rest: string } | null {
  if (!text) return null;
  let link: PostLink | null = null;
  const kept: string[] = [];
  for (const part of text.split(/(\s+)/)) {
    const m: RegExpExecArray | null = link ? null : LINK_RE.exec(part);
    if (m) link = { type: m[1]!.toLowerCase() === 'library' ? 'library' : 'image', id: m[2]!.toLowerCase() };
    else kept.push(part);
  }
  return link ? { link, rest: kept.join('').trim() } : null;
}
