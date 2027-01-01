import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { LETTERS_HOME_PATH } from '../letters/homePath';
import { resolveDeepLink } from '../notifications/inbox';
import { pushSupported } from './device';

/**
 * What a chat, a post or a profile asks as it opens, for a notification or a link that starts the app on one. The
 * questions go out beside the session check (api/firstQuestions.ts), so the page finds its answers rather than waiting one
 * more journey to the server. They stand here as the pages ask them; arrival.test.tsx opens the pages and compares.
 */
const ASKED_BY = {
  chat: (id: string) => [`/chat/${id}/messages`, '/chat/conversations'],
  group: (id: string) => [`/groups/${id}/chat`, `/groups/${id}`, '/me/groups/unread'],
  post: (id: string) => [`/library/posts/${id}`, `/posts/library/${id}/engagement`, `/library/posts/${id}/comments?sort=newest`],
  picture: (id: string) => [`/images/${id}`, `/posts/image/${id}/engagement`, `/images/${id}/comments?sort=newest`],
  profile: (id: string) => [`/users/${id}`, `/users/${id}/friends?limit=3`, `/users/${id}/memories`, `/users/${id}/activity?kind=posts&half=first&limit=12`],
} as const;

/** How long the phone has to say what opened the app; the session check waits no longer for it. */
const ANSWER_MS = 150;

/** What the page behind a notification asks (push/routing.ts); nothing where it leads somewhere else. */
export function askedByNotification(data: Record<string, unknown>): readonly string[] {
  const link = resolveDeepLink(data);
  switch (link?.screen) {
    case 'Chat':
      return ASKED_BY.chat(link.params.userId);
    case 'GroupThread':
      return ASKED_BY.group(link.params.groupId);
    case 'LibraryPost':
      return ASKED_BY.post(link.params.postId);
    case 'MemeDetail':
      return ASKED_BY.picture(link.params.postId);
    case 'Profile':
      return ASKED_BY.profile(link.params.userId);
    case 'Letters':
      return [LETTERS_HOME_PATH];
    case 'Badges':
      return ['/me/badges'];
    default:
      return [];
  }
}

/** The same for a shared link, at the website's addresses, and for the letter widget's. */
export function askedByLink(url: string): readonly string[] {
  if (/\/app\/letters(?:[?#]|$)/.test(url)) return [LETTERS_HOME_PATH];
  const [, place, id] = /\/app\/(library|dimen|users)\/([^/?#]+)/.exec(url) ?? [];
  if (!id) return [];
  return place === 'library' ? ASKED_BY.post(id) : place === 'dimen' ? ASKED_BY.picture(id) : ASKED_BY.profile(id);
}

async function asked(): Promise<readonly string[]> {
  const tapped = pushSupported() ? Notifications.getLastNotificationResponse() : null;
  if (tapped) return askedByNotification(tapped.notification.request.content.data ?? {});
  const url = await Linking.getInitialURL();
  return url ? askedByLink(url) : [];
}

let told = false;

/** What the page that the app was opened for asks, told once; nothing when it was opened by itself. */
export function askedOnArrival(): Promise<readonly string[]> {
  if (told) return Promise.resolve([]);
  told = true;
  const late = new Promise<readonly string[]>((answer) => setTimeout(() => answer([]), ANSWER_MS));
  return Promise.race([asked().catch(() => []), late]);
}
