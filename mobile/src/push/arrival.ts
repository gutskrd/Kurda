import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { LETTERS_HOME_PATH } from '../letters/homePath';
import { expectPage } from '../navigation/pageComing';
import { pushSupported } from './device';
import { pushTarget, type PushTarget } from './target';

/**
 * What somebody came for when a notification or a link started the app: the questions of the page behind it, which go out
 * beside the session check (api/firstQuestions.ts), so the page finds its answers rather than waiting one more journey to
 * the server; and the tab to start on, so Home is not built only to be left. The questions stand here as the pages ask
 * them; arrival.test.tsx opens the pages and compares.
 */
export interface Arrival {
  asks: readonly string[];
  /** Whether Home opens: under a page it is built later (navigation/pageComing.ts), and beside another tab when it is turned to. */
  home: boolean;
}

const ASKED_BY = {
  chat: (id: string) => [`/chat/${id}/messages`, '/chat/conversations'],
  group: (id: string) => [`/groups/${id}/chat`, `/groups/${id}`, '/me/groups/unread'],
  post: (id: string) => [`/library/posts/${id}`, `/posts/library/${id}/engagement`, `/library/posts/${id}/comments?sort=newest`],
  picture: (id: string) => [`/images/${id}`, `/posts/image/${id}/engagement`, `/images/${id}/comments?sort=newest`],
  profile: (id: string) => [`/users/${id}`, `/users/${id}/friends?limit=3`, `/users/${id}/memories`, `/users/${id}/activity?kind=posts&half=first&limit=12`],
} as const;

/** How long the phone has to say what opened the app; the session check waits no longer for it. */
const ANSWER_MS = 150;

/** The tabs a notification leads to, each with its address and what it asks. */
const TABS = {
  learn: { address: 'hevalo://learn?view=lessons', asks: ['/courses', '/practice/due', '/me/daily-goal', '/me/wallet'], home: false },
  inbox: { address: 'hevalo://messages?view=activity', asks: ['/me/notifications'], home: false },
  garden: { address: 'hevalo://garden', asks: ['/me/garden'], home: false },
} as const;

function tabBehind(target: PushTarget): (typeof TABS)[keyof typeof TABS] | null {
  if (target.kind !== 'link') return TABS[target.kind];
  return target.link.screen === 'Garden' ? TABS.garden : null;
}

const over = (asks: readonly string[]): Arrival => ({ asks, home: false });
/** Opened from its icon, or for something that is not asked ahead. */
const BY_ITSELF: Arrival = { asks: [], home: true };

export function arrivalBehind(target: PushTarget): Arrival {
  const tab = tabBehind(target);
  if (tab || target.kind !== 'link') return tab ?? BY_ITSELF;
  const { link } = target;
  switch (link.screen) {
    case 'Chat':
      return over(ASKED_BY.chat(link.params.userId));
    case 'GroupThread':
      return over(ASKED_BY.group(link.params.groupId));
    case 'LibraryPost':
      return over(ASKED_BY.post(link.params.postId));
    case 'MemeDetail':
      return over(ASKED_BY.picture(link.params.postId));
    case 'Profile':
      return over(ASKED_BY.profile(link.params.userId));
    case 'Letters':
      return over([LETTERS_HOME_PATH]);
    case 'Badges':
      return over(['/me/badges']);
    // The game it leads to opens only once the invite has been taken.
    case 'PlayInvite':
      return BY_ITSELF;
    default:
      return over([]);
  }
}

/** The same for a shared link, at the website's addresses, and for the letter widget's. */
export function arrivalByLink(url: string): Arrival {
  if (/\/app\/letters(?:[?#]|$)/.test(url)) return over([LETTERS_HOME_PATH]);
  if (/(?:\/\/|\/app\/)learn(?:[?#]|$)/.test(url)) return TABS.learn;
  // A friend code's `/add/<id>` is that person's profile, read from a scan in capitals.
  const [, place, written] = /\/(?:app\/(library|dimen|users)|add)\/([^/?#]+)/i.exec(url) ?? [];
  if (!written) return BY_ITSELF;
  const id = written.toLowerCase();
  return over(place === 'library' ? ASKED_BY.post(id) : place === 'dimen' ? ASKED_BY.picture(id) : ASKED_BY.profile(id));
}

/** Where the notification that started the app leads, until it has been followed (PushHost). */
function tapped(): PushTarget | null {
  const response = pushSupported() ? Notifications.getLastNotificationResponse() : null;
  return response ? pushTarget(response.notification.request.content.data) : null;
}

/** The address the navigation starts on (App.tsx): the tab a tapped notification leads to, or the link that was opened. */
export async function addressOnArrival(): Promise<string | null> {
  const target = tapped();
  const tab = target && tabBehind(target);
  if (target && !tab && !arrivalBehind(target).home) expectPage();
  return tab?.address ?? Linking.getInitialURL();
}

let told = false;

/** What the app was opened for, told once. */
export function onArrival(): Promise<Arrival> {
  if (told) return Promise.resolve(BY_ITSELF);
  told = true;
  const target = tapped();
  if (target) return Promise.resolve(arrivalBehind(target));
  const link = Linking.getInitialURL().then((url) => (url ? arrivalByLink(url) : BY_ITSELF));
  const late = new Promise<Arrival>((answer) => setTimeout(() => answer(BY_ITSELF), ANSWER_MS));
  return Promise.race([link.catch(() => BY_ITSELF), late]);
}
