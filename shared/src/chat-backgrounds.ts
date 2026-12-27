/**
 * The background of a chat. Everybody in the chat sees it. A Hevalo+ member puts it there, on at most three chats at once,
 * and it stays when their membership ends. A chat has one at a time: whoever puts another there takes its place.
 *
 * There are the shop's own backgrounds, made as tall as a phone (scripts/generate-chat-grounds.mjs), and a photo of one's
 * own, which is checked like any picture and passes only between people known to be adults.
 */

/** How many chats one person can have a background on: for a fourth, one is taken off first. */
export const CHAT_BACKGROUNDS_MAX = 3;

/** The ready-made ones, in the order they are offered: the shop's items (`bg-<look>`) under their names there, then five stories' covers. */
export const CHAT_BACKGROUNDS = [
  { look: 'card-merga-nergizan', name: 'Mêrga Nêrgizan' },
  { look: 'card-peze-zozanan', name: 'Pezê Zozanan' },
  { look: 'card-hewraman', name: 'Hewraman' },
  { look: 'card-newroza-akre', name: 'Newroza Akrê' },
  { look: 'card-keleha-hewlere', name: 'Keleha Hewlêrê' },
  { look: 'card-kone-res', name: 'Konê Reş' },
  { look: 'card-pira-delal', name: 'Pira Delal' },
  { look: 'card-baxe-hinaran', name: 'Baxê Hinaran' },
  { look: 'card-seva-gusterkan', name: 'Şeva Gûstêrkan' },
  { look: 'card-zebesen-amede', name: 'Zebeşên Amedê' },
  { look: 'card-zeytunen-efrine', name: 'Zeytûnên Efrînê' },
  { look: 'card-quling', name: 'Quling' },
  { look: 'made-kilima-sor', name: 'Kilîma Sor' },
  { look: 'made-kilima-sin', name: 'Kilîma Şîn' },
  { look: 'made-kilima-kesk', name: 'Kilîma Kesk' },
  { look: 'made-kilima-zer', name: 'Kilîma Zer' },
  { look: 'made-kilima-gulan', name: 'Kilîma Gulan' },
  { look: 'made-kilima-mor', name: 'Kilîma Mor' },
  { look: 'made-kilima-seve', name: 'Kilîma Şevê' },
  { look: 'plus-qedife', name: 'Qedîfeya Şahane' },
  { look: 'made-daristana-seve', name: 'Daristana Şevê' },
  { look: 'made-evara-zerin', name: 'Êvara Zêrîn' },
  { look: 'made-hevalo', name: 'Hevalo' },
  { look: 'made-gola-sin', name: 'Gola Şîn' },
  { look: 'made-ronahiya-bakur', name: 'Ronahiya Bakur' },
  { look: 'made-ezmane-sterkan', name: 'Ezmanê Stêrkan' },
  { look: 'made-agire-newroze', name: 'Agirê Newrozê' },
  { look: 'made-newroz', name: 'Rengên Newrozê' },
  { look: 'made-bihar', name: 'Bihar' },
  { look: 'made-zozan', name: 'Zozan' },
  { look: 'made-lalezar', name: 'Lalezar' },
  { look: 'made-bin-erxewanan', name: 'Binê Erxewanan' },
  { look: 'made-seva-zozanan', name: 'Şeva Zozanan' },
  { look: 'made-seva-sor', name: 'Şeva Sor' },
  { look: 'made-evara-sor', name: 'Êvara Sor' },
  { look: 'made-berbang', name: 'Berbang' },
  { look: 'made-berfa-ciyayan', name: 'Berfa Çiyayan' },
  { look: 'made-mija-gulan', name: 'Mija Gulan' },
  { look: 'made-mij', name: 'Mij' },
  { look: 'made-heyva-zivin', name: 'Heyva Zîvîn' },
  { look: 'story-sahmaran', name: 'Şahmaran' },
  { look: 'story-mem-u-zin', name: 'Mem û Zîn' },
  { look: 'story-siyabend', name: 'Siyabend û Xecê' },
  { look: 'story-dimdim', name: 'Kela Dimdimê' },
  { look: 'story-kawa', name: 'Kawayê Hesinkar' },
] as const;
export type ReadyChatBackground = (typeof CHAT_BACKGROUNDS)[number]['look'];

/** A ready-made one, or a photo of somebody's own. */
export type ChatBackgroundLook = ReadyChatBackground | 'photo';

export const isReadyChatBackground = (value: unknown): value is ReadyChatBackground => CHAT_BACKGROUNDS.some((one) => one.look === value);

/** Where the picture of a ready-made one is, on the site that also holds the shop's. `small` is the one to choose from. */
export const chatBackgroundPath = (look: ReadyChatBackground, small = false): string => `/cosmetics/chat/${small ? 'small/' : ''}${look}.webp`;

/** A chat with one person, or a group's. */
export const CHAT_KINDS = ['person', 'group'] as const;
export type ChatKind = (typeof CHAT_KINDS)[number];

/** The background of a chat, as one of the people in it gets it. */
export interface ChatBackground {
  /** names the background a report is about */
  id: string;
  look: ChatBackgroundLook;
  /** a photo's address */
  photo: string | null;
  /** a photo somebody from the team looks at first: until then only who put it there gets it */
  checking: boolean;
  by: { id: string; name: string };
  /** in a chat of two either can; in a group who put it there, and its owner and admins */
  mayTakeOff: boolean;
}

/** A chat somebody has a background on, with what the chat is called, so it can be named where one has to go. */
export interface OwnChatBackground {
  chat: ChatKind;
  /** the other person, or the group */
  id: string;
  look: ChatBackgroundLook;
  name: string;
  avatarUrl: string | null;
}
