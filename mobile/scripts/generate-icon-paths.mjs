/**
 * Generates the phone's icon path data from the icon family the web app uses (`@phosphor-icons/react`), at the
 * same weight. React Native cannot use that package without shipping every glyph, so the path data for the icons
 * the app names is extracted here and committed: identical artwork, no new dependency. The admin console's set is
 * written beside it from the same map, so a thing looks the same in the app and in the console.
 *
 * Run from the repo root after changing MAP:
 *
 *   node mobile/scripts/generate-icon-paths.mjs
 *
 * It reads the package from node_modules, the same copy the web app builds against, so the two cannot drift
 * without this being rerun and the diff showing.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// Relative to this file, not cwd: npm runs workspace scripts from the workspace directory, so `--check` from
// mobile/ must still find the repo root.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFS = path.join(ROOT, 'node_modules/@phosphor-icons/react/dist/defs');
const OUT = path.join(ROOT, 'mobile/src/theme/icon-paths.ts');
const CONSOLE_OUT = path.join(ROOT, 'admin/src/ui/icon-paths.ts');

/**
 * What each icon name in the app is drawn as. Where the web app names an icon for the same job this uses the same
 * glyph, and the comment says which, so a change on one side is visible on the other. `weight` defaults to
 * regular, as `ICON_WEIGHT` in the web façade does.
 */
const MAP = {
  // --- The shell, matched to the web nav one destination at a time ---
  book: { glyph: 'BookOpen', note: 'web BookIcon — Learn' },
  'page-plus': { glyph: 'FilePlus', note: 'another page for what is being written' },
  text: { glyph: 'TextAa', note: 'web TextIcon — letters and words' },
  dictionary: { glyph: 'BookOpenText', note: 'web DictionaryIcon — the dictionary' },
  people: { glyph: 'Users', note: 'web UsersIcon — friends, a group' },
  'people-many': { glyph: 'UsersFour', note: 'the people a private account let in' },
  person: { glyph: 'User', note: 'web UserIcon — one person, an account, you' },
  home: { glyph: 'House', note: 'web HomeIcon — the tab bar falls back to it' },
  search: { glyph: 'MagnifyingGlass', note: 'web SearchIcon — one field for people, words, lessons and games' },
  // The tab you are on is drawn solid, the others in outline: a change of shape, not only of colour.
  'home-fill': { glyph: 'House', weight: 'fill', note: 'the Home tab, while you are on it' },
  'book-fill': { glyph: 'BookOpen', weight: 'fill', note: 'the Learn tab, while you are on it' },
  'send-fill': { glyph: 'PaperPlaneTilt', weight: 'fill', note: 'the Messages tab, while you are on it' },
  'person-fill': { glyph: 'User', weight: 'fill', note: 'the Profile tab in the system bar, while you are on it' },

  // --- What a post is about, one picture for each tag (shared post-tags.ts) ---
  tag: { glyph: 'Tag', note: 'adding tags to a post' },
  'tag-question': { glyph: 'Question', note: 'a question' },
  'tag-language': { glyph: 'Translate', note: 'the language itself' },
  'tag-music': { glyph: 'MusicNotes', note: 'songs and instruments' },
  'tag-food': { glyph: 'BowlFood', note: 'cooking and eating' },
  'tag-family': { glyph: 'UsersThree', note: 'the family' },
  'tag-newroz': { glyph: 'Campfire', note: 'the fire of Newroz' },
  'tag-celebration': { glyph: 'HandsClapping', note: 'a feast, a wedding, good news' },
  'tag-meetup': { glyph: 'MapPinArea', note: 'a place to meet at' },
  'tag-poem': { glyph: 'Feather', note: 'poems, written with a quill' },
  'tag-culture': { glyph: 'Rug', note: 'a kilim' },
  'tag-clothes': { glyph: 'Dress', note: 'clothes' },
  'tag-history': { glyph: 'Scroll', note: 'what was before' },
  'tag-art': { glyph: 'PaintBrush', note: 'painting and making' },
  'tag-books': { glyph: 'Books', note: 'reading' },
  'tag-humour': { glyph: 'SmileyWink', note: 'a joke' },
  'tag-nature': { glyph: 'Tree', note: 'plants and weather' },
  'tag-mountains': { glyph: 'Mountains', note: 'the mountains' },
  'tag-village': { glyph: 'HouseLine', note: 'the village, home' },
  'tag-animals': { glyph: 'PawPrint', note: 'animals' },
  'tag-travel': { glyph: 'Suitcase', note: 'journeys' },
  'tag-sport': { glyph: 'SoccerBall', note: 'games and sport' },

  // --- The rest of the web façade: same glyph, same job ---
  chat: { glyph: 'ChatCircle', note: 'web ChatsIcon' },
  bell: { glyph: 'Bell', note: 'web BellIcon' },
  'bell-slash': { glyph: 'BellSlash', note: 'web BellSlashIcon — a conversation that does not buzz the phone' },
  gear: { glyph: 'Gear', note: 'web GearIcon' },
  'sign-out': { glyph: 'SignOut', note: 'web SignOutIcon — leaving, not a person' },
  trash: { glyph: 'Trash', note: 'web TrashIcon — throw away, always behind a confirm' },
  download: { glyph: 'DownloadSimple', note: 'a copy of your data, coming to you' },
  translate: { glyph: 'Translate', note: 'the language the interface is in' },
  close: { glyph: 'X', note: 'web CloseIcon' },
  plus: { glyph: 'Plus', weight: 'bold', note: 'web PlusIcon, which it renders bold — add something, saying nothing about what' },
  heart: { glyph: 'Heart', note: 'web HeartIcon' },
  'smiley-meh': { glyph: 'SmileyMeh', note: 'nearly: how a take of one’s own sounded' },
  'smiley-sad': { glyph: 'SmileySad', note: 'not yet: how a take of one’s own sounded' },
  'smiley-fill': { glyph: 'Smiley', weight: 'fill', note: 'the faces to answer a day with, behind one smile' },
  'heart-fill': { glyph: 'Heart', weight: 'fill', note: 'web HeartIcon at fill — already liked' },
  repost: { glyph: 'Repeat', note: 'once more: a rematch, a story played again' },
  share: { glyph: 'ShareNetwork', note: 'web ShareIcon — not the iOS box-and-arrow, which means nothing off iOS' },
  link: { glyph: 'LinkSimple', note: 'web LinkIcon — the address of a thing, for copying' },
  send: { glyph: 'PaperPlaneTilt', note: 'web SendIcon — sending, to a person' },
  image: { glyph: 'Image', note: 'web PhotoIcon' },
  video: { glyph: 'VideoCamera', note: 'a video on somebody’s day' },
  coin: { glyph: 'Coin', note: 'web CoinIcon — Zêr' },
  cart: { glyph: 'Storefront', note: 'web ShopIcon' },
  trophy: { glyph: 'Trophy', note: 'web TrophyIcon' },
  speaker: { glyph: 'Waveform', note: 'web WaveformIcon — hear it said' },
  moon: { glyph: 'Moon', note: 'web MoonIcon' },
  eye: { glyph: 'Eye', note: 'web EyeIcon' },
  'eye-off': { glyph: 'EyeSlash', note: 'web EyeIcon off' },
  'chevron-right': { glyph: 'CaretRight', note: 'web ChevronIcon' },
  bookmark: { glyph: 'BookmarkSimple', note: 'web BookmarkIcon — Saved, and a word you keep' },
  'bookmark-fill': { glyph: 'BookmarkSimple', weight: 'fill', note: 'the same bookmark, already kept' },

  // --- Gifts in chat, and safety (reports, account standing) ---
  gift: { glyph: 'Gift', note: 'web GiftIcon — a present, in the chat, the shop and on posts' },
  more: { glyph: 'DotsThree', weight: 'bold', note: 'more things you can do with this — report, block — behind one quiet button' },
  shield: { glyph: 'ShieldCheck', note: 'your account standing: what is limited, why, and asking for a review' },
  lifebuoy: { glyph: 'Lifebuoy', note: 'help, shown first when someone may hurt themselves' },
  block: { glyph: 'Prohibit', note: 'block someone — ends it for you, tells nobody' },

  // --- Named here, since the web has no counterpart yet ---
  'chevron-left': { glyph: 'CaretLeft', note: 'back, the mirror of ChevronIcon' },
  'chevron-down': { glyph: 'CaretDown', note: 'a section that opens' },
  check: { glyph: 'Check', note: 'done, chosen, claimed' },
  'check-circle-fill': { glyph: 'CheckCircle', weight: 'fill', note: 'it is done, said in a card at the foot' },
  star: { glyph: 'Star', note: 'tags and badges, the daily puzzle, handing a club over' },
  bolt: { glyph: 'Lightning', note: 'speed — the race, and a quick game' },
  'bolt-fill': { glyph: 'Lightning', weight: 'fill', note: 'XP, beside its number' },
  flame: { glyph: 'Flame', note: 'a streak' },
  'flame-fill': { glyph: 'Flame', weight: 'fill', note: 'lighting the garden’s oven' },
  'grains-fill': { glyph: 'Grains', weight: 'fill', note: 'setting the garden’s mill to work' },
  'hand-heart': { glyph: 'HandHeart', note: 'standing by Kurdish as a member' },
  'hand-heart-fill': { glyph: 'HandHeart', weight: 'fill', note: 'handing Hevalo what he asks for' },
  ice: { glyph: 'Snowflake', note: 'a streak freeze' },
  palette: { glyph: 'Palette', note: 'appearance' },
  globe: { glyph: 'Globe', note: 'the world, on the league and onboarding screens' },
  mail: { glyph: 'Envelope', note: 'sign in with an email address' },
  alert: { glyph: 'Warning', note: 'something went wrong' },
  apple: { glyph: 'AppleLogo', note: 'sign in with Apple' },

  // --- Distinct glyphs so the games do not look alike ---
  grid: { glyph: 'GridFour', note: 'Peyvok — a board of letter squares, which is what the game is' },
  lightbulb: { glyph: 'Lightbulb', note: 'a grammar tip, which says what is coming rather than that something nice is' },

  // --- Typing, rating Hevalo and writing a post ---
  keyboard: { glyph: 'Keyboard', note: 'keyboard settings and the guide to adding a Kurdish keyboard' },
  backspace: { glyph: 'Backspace', note: 'delete a letter — the Peyvok key drew an ✕, which reads as "close"' },
  'key-return': { glyph: 'KeyReturn', note: 'Enter on the Peyvok keyboard: send this guess' },
  'star-fill': { glyph: 'Star', weight: 'fill', note: 'a star chosen in the rating box' },
  pencil: { glyph: 'PencilSimple', note: 'edit your own post' },
  'text-t': { glyph: 'TextT', note: 'give a post a title' },
  quotes: { glyph: 'Quotes', note: 'source / credit — where a quote or a picture came from' },
  rules: { glyph: 'Scales', note: 'web RulesIcon — the terms of use' },

  // --- The way into everything the tab bar has no room for ---
  menu: { glyph: 'List', note: 'the profile menu; three lines, which is what a menu is understood to look like' },

  // --- Replacements for typographic characters used as icons ---
  stop: { glyph: 'Stop', weight: 'fill', note: 'stop recording — the square the speaking exercise typed as U+25A0' },
  record: { glyph: 'Record', weight: 'fill', note: 'start recording — the dot it typed as U+25CF, which is not even round in every font' },
  flag: { glyph: 'Flag', note: 'report this to a moderator; the screens used U+2690, a flag outline most fonts do not have' },
  microphone: { glyph: 'Microphone', note: 'record a voice note — the emoji renders as a whole illustration beside monochrome icons' },
  google: { glyph: 'GoogleLogo', note: 'sign in with Google' },

  // --- Stories, and playing with friends ---
  story: { glyph: 'BookOpenText', note: 'Stories — a page with lines on it, so it is not Learn’s open book' },
  headphones: { glyph: 'Headphones', note: 'a story someone has read aloud, every sentence of it' },
  'audio-play': { glyph: 'Play', weight: 'fill', note: 'play a recording — a filled triangle; games have their own controller (shared `HEVALO_GLYPHS.game`)' },
  'audio-pause': { glyph: 'Pause', weight: 'fill', note: 'pause a recording' },
  'skip-back': { glyph: 'SkipBack', note: 'the sentence before' },
  'skip-forward': { glyph: 'SkipForward', note: 'the sentence after' },
  timer: { glyph: 'Timer', note: 'a question with a clock, and extra time' },
  'user-plus': { glyph: 'UserPlus', note: 'invite a friend to play' },
  'user-minus': { glyph: 'UserMinus', note: 'end a friendship' },
  wave: { glyph: 'HandWaving', note: 'say goodbye to a pen friend' },
  undo: { glyph: 'ArrowCounterClockwise', note: 'start over' },
  mute: { glyph: 'SpeakerSlash', note: 'see less of someone, without telling them' },
  infinity: { glyph: 'Infinity', note: 'as often as one likes' },
  crown: { glyph: 'Crown', note: 'the host of a game' },
  ticket: { glyph: 'Ticket', note: 'a game’s join code, and the way in with one' },
  copy: { glyph: 'Copy', note: 'copy a join code' },

  // --- Friend codes ---
  'qr-code': { glyph: 'QrCode', note: 'web QrCodeIcon — your friend code, to show someone' },
  scan: { glyph: 'Scan', note: 'scan a friend code with the camera' },

  // --- The camera for posts ---
  camera: { glyph: 'Camera', note: 'take a photo for a post' },
  'camera-flip': { glyph: 'CameraRotate', note: 'turn to the camera on the other side of the phone' },
  'flash-off': { glyph: 'LightningSlash', note: 'the camera’s flash, off' },
  'flash-on': { glyph: 'Lightning', note: 'the camera’s flash, on for every photo' },
  'flash-auto': { glyph: 'LightningA', note: 'the camera’s flash, on when the light is low' },

  // --- The composer's tools row ---
  scissors: { glyph: 'Scissors', note: 'cutting a sticker out of a photo, and the stickers a person made' },
  sticker: { glyph: 'Sticker', note: 'stickers on a post’s paper or on its pictures' },
  poll: { glyph: 'ChartBarHorizontal', note: 'a poll under a post’s words, its choices as bars' },

  // --- Game Ranks, leagues and badges ---
  mountains: { glyph: 'Mountains', note: 'Game Ranks: the climb from Deşt to Lûtke' },
  medal: { glyph: 'Medal', note: 'badges' },
  handshake: { glyph: 'Handshake', note: 'a Friendly game: played for fun, ranks stay as they are' },
  'move-up': { glyph: 'CaretDoubleUp', weight: 'bold', note: 'the league’s promotion zone, said in words beside it too' },
  'move-down': { glyph: 'CaretDoubleDown', weight: 'bold', note: 'the league’s demotion zone, said in words beside it too' },
  'seal-check': { glyph: 'SealCheck', weight: 'fill', note: 'safe this week: the weekly goal is met' },
  lock: { glyph: 'Lock', note: 'a badge tier not reached yet, a private account' },
  question: { glyph: 'Question', note: 'a rank still settling (the "?" beside the points)' },
  calendar: { glyph: 'CalendarBlank', note: 'when a week or a season ends, in local time' },
  'shield-fill': { glyph: 'ShieldCheck', weight: 'fill', note: 'a rank shield still covering a game' },

  // --- The shop, inventory and gift picker, by kind ---
  tag: { glyph: 'Tag', note: 'a tag for the profile, such as the Kurdish tag: an item with no picture of its own' },
  sort: { glyph: 'ArrowsDownUp', note: 'the order a list is in — featured, by price, by name' },
  filter: { glyph: 'Funnel', note: 'web FunnelIcon — narrow a list to one kind: the wall to its pictures' },
  'filter-fill': { glyph: 'Funnel', weight: 'fill', note: 'the same, while a filter is on' },

  // --- The five tabs and their contents ---
  compose: { glyph: 'NotePencil', note: 'start a new conversation — a page and a pencil, not the paper plane the tab is' },
  history: { glyph: 'ClockCounterClockwise', note: 'a search you made before' },
  clock: { glyph: 'Clock', note: 'the wall newest first; history is the oldest first' },
  'clear-fill': { glyph: 'XCircle', weight: 'fill', note: 'empty a search field — the filled circle every platform puts at the end of one' },
  review: { glyph: 'Cards', note: 'Review: the words due again, as a stack of cards' },
  target: { glyph: 'Target', note: 'Practice → Mistakes: what was missed, to aim at again' },

  // --- Haptics ---
  vibrate: { glyph: 'Vibrate', note: 'Settings → Vibration: whether this phone buzzes' },

  // --- The garden ---
  'load-fill': { glyph: 'BoxArrowDown', weight: 'fill', note: 'what there is, loaded into the village’s cart' },
  shovel: { glyph: 'Shovel', note: 'what the garden is worked with: seeds, paths and looks, folded into one button' },
  plant: { glyph: 'Plant', note: 'web PlantIcon — Settings → Calm garden' },

  // --- The shops' section tabs: one glyph per section, the same as the website's, filled on the chosen tab ---
  'plant-fill': { glyph: 'Plant', weight: 'fill', note: 'the Shop’s bird and garden, chosen' },
  package: { glyph: 'Package', note: 'web PackageIcon — the Shop’s offers' },
  'package-fill': { glyph: 'Package', weight: 'fill', note: 'the Shop’s offers, chosen' },
  'image-fill': { glyph: 'Image', weight: 'fill', note: 'the Shop’s backgrounds, chosen' },
  'corners-out': { glyph: 'CornersOut', note: 'a post with nothing over it' },
  'frame-corners': { glyph: 'FrameCorners', note: 'web FrameCornersIcon — the Shop’s frames' },
  'frame-corners-fill': { glyph: 'FrameCorners', weight: 'fill', note: 'the Shop’s frames, chosen' },
  'tag-fill': { glyph: 'Tag', weight: 'fill', note: 'the Shop’s tags, chosen' },
  'gift-fill': { glyph: 'Gift', weight: 'fill', note: 'the Shop’s gifts, chosen' },
  'tiles-fill': { glyph: 'SquaresFour', weight: 'fill', note: 'the Shop’s other items, chosen' },
  basket: { glyph: 'Basket', note: 'web BasketIcon — the seed shop’s harvest' },
  'basket-fill': { glyph: 'Basket', weight: 'fill', note: 'the seed shop’s harvest, chosen' },
  'drop-fill': { glyph: 'Drop', weight: 'fill', note: 'water, on the garden’s next-step button, where the coloured drop would not show on green' },
  flower: { glyph: 'Flower', note: 'web FlowerIcon — the seed shop’s flowers' },
  'flower-fill': { glyph: 'Flower', weight: 'fill', note: 'the seed shop’s flowers, chosen' },
  tree: { glyph: 'Tree', note: 'web TreeIcon — the seed shop’s trees' },
  'tree-fill': { glyph: 'Tree', weight: 'fill', note: 'the seed shop’s trees, chosen' },
  park: { glyph: 'Park', note: 'web ParkIcon — the seed shop’s things for the garden: a bench beside a tree' },
  'park-fill': { glyph: 'Park', weight: 'fill', note: 'the seed shop’s things for the garden, chosen' },
  'medal-fill': { glyph: 'Medal', weight: 'fill', note: 'the seed shop’s keepsakes, chosen' },
  flask: { glyph: 'Flask', note: 'web FlaskIcon — the seed shop’s potions for lessons' },
  'flask-fill': { glyph: 'Flask', weight: 'fill', note: 'the seed shop’s potions, chosen' },

  // --- Signed-in devices ---
  devices: { glyph: 'Devices', note: 'Settings → Signed-in devices, and a device that never said what it is' },
  'device-phone': { glyph: 'DeviceMobile', note: 'a phone signed in to your account' },
  'device-tablet': { glyph: 'DeviceTablet', note: 'a tablet signed in to your account' },
  'device-computer': { glyph: 'Laptop', note: 'a computer signed in to your account, through a browser' },

  // --- Who runs the app ---
  'place-work': { glyph: 'Briefcase', note: 'Settings → the company’s registration number: a place of work' },

  // --- Kurdish Detective's board ---
  pin: { glyph: 'PushPin', weight: 'fill', note: 'web PinIcon — a card pinned to the case board' },
  notebook: { glyph: 'Notebook', note: 'web NotebookIcon — the deductions made so far' },
  ear: { glyph: 'Ear', note: 'web OverheardIcon — talk overheard' },
  note: { glyph: 'Note', note: 'web NoteIcon — a note left behind' },
  statement: { glyph: 'ChatText', note: 'web StatementIcon — what someone said' },
  gavel: { glyph: 'Gavel', note: 'web AccuseIcon — the accusation' },

  // --- Answering a lesson ---
  sound: { glyph: 'SpeakerHigh', note: 'sounds on, in the settings' },
  'speaker-off': { glyph: 'SpeakerSlash', weight: 'fill', note: 'the sound of videos, off' },
  'speaker-high': { glyph: 'SpeakerHigh', weight: 'fill', note: 'the clip in a listening bubble: tap to hear it again' },
  tiles: { glyph: 'SquaresFour', note: 'answer with word tiles rather than the keyboard' },

  // --- The letter widget ---
  widget: { glyph: 'SquaresFour', note: 'the letter widget on the home screen: the squares a phone shows for its widgets' },

  // --- What the road's stop to do now opens, on its face ---
  'lesson-words': { glyph: 'TextAa', weight: 'fill', note: 'web WordsIcon — a lesson bringing in new words; not Review’s cards' },
  'lesson-talk': { glyph: 'ChatsCircle', weight: 'fill', note: 'web TalkIcon — a lesson with a conversation to take part in' },
  'lesson-practice': { glyph: 'Barbell', weight: 'fill', note: 'web PracticeIcon — a lesson going over words already met' },
  stamp: { glyph: 'Stamp', weight: 'fill', note: 'web StampIcon — the stamp that presses a finished topic’s wax seal' },
};

/**
 * The console's icons: the name of the app's icon for the same thing, or a glyph of the family for what only the
 * console has. The icons Hevalo draws itself are not here; the console reads those from shared, as the app does.
 */
const CONSOLE = {
  // --- Its pages ---
  chart: { glyph: 'ChartBar', note: 'analytics' },
  users: 'people',
  'users-fill': { glyph: 'Users', weight: 'fill', note: 'the Users tab, while you are on it' },
  wave: 'wave',
  mail: 'mail',
  inbox: { glyph: 'Tray', note: 'nothing waiting' },
  staff: { glyph: 'UserGear', note: 'the team and what each may do' },
  scale: 'rules',
  gavel: 'gavel',
  returns: { glyph: 'UserSwitch', note: 'somebody banned who may be back' },
  shield: 'shield',
  'shield-alert': { glyph: 'ShieldWarning', note: 'flagged by an automatic check' },
  bot: { glyph: 'Robot', note: 'accounts that may be programs' },
  lifebuoy: 'lifebuoy',
  notebook: 'notebook',
  note: 'note',
  pin: 'pin',
  book: 'book',
  story: 'story',
  tag: 'tag',
  calendar: 'calendar',
  words: 'text',
  grid: 'grid',
  rhyme: 'tag-music',
  keyboard: 'keyboard',
  trophy: 'trophy',
  award: 'medal',
  coins: 'coin',
  earn: { glyph: 'HandCoins', note: 'what each thing earns' },
  store: 'cart',
  image: 'image',
  video: 'video',
  approve: { glyph: 'CheckCircle', note: 'a yes from a second person' },
  toggle: { glyph: 'ToggleRight', note: 'feature flags' },
  offline: { glyph: 'WifiSlash', note: 'offline mode' },
  phone: 'device-phone',
  history: 'history',
  globe: 'globe',
  gear: 'gear',
  mic: 'microphone',
  'mic-fill': { glyph: 'Microphone', weight: 'fill', note: 'a recording page’s tab, while you are on it' },
  speaker: 'speaker',

  // --- What is done on them ---
  alert: 'alert',
  list: { glyph: 'ListBullets', note: 'a list to read through' },
  lock: 'lock',
  search: 'search',
  menu: 'menu',
  close: 'close',
  chevronLeft: 'chevron-left',
  chevronRight: 'chevron-right',
  chevronDown: 'chevron-down',
  chevronUp: { glyph: 'CaretUp', note: 'the other way from chevronDown' },
  arrowLeft: { glyph: 'ArrowLeft', note: 'the page before' },
  arrowRight: { glyph: 'ArrowRight', note: 'the page after' },
  more: 'more',
  refresh: { glyph: 'ArrowsClockwise', note: 'read again' },
  plus: 'plus',
  play: 'audio-play',
  stop: 'stop',
  pause: 'audio-pause',
  info: { glyph: 'Info', note: 'worth knowing' },
  logout: 'sign-out',
  external: { glyph: 'ArrowSquareOut', note: 'opens elsewhere' },
  sort: 'sort',
  filter: 'filter',
  upload: { glyph: 'UploadSimple', note: 'a file from this device' },
  download: 'download',
  redo: 'undo',
  code: { glyph: 'Code', note: 'raw data' },
  star: 'star',
  'star-fill': 'star-fill',
  sun: { glyph: 'Sun', note: 'the light theme' },
  moon: 'moon',
  monitor: 'device-computer',
  key: { glyph: 'Key', note: 'a passkey or a recovery code' },
  fingerprint: { glyph: 'Fingerprint', note: 'signing in with a passkey' },
};

/** Every shape in one weight of one glyph, in the order Phosphor draws them. */
function shapes(glyph, weight) {
  const file = path.join(DEFS, `${glyph}.es.js`);
  if (!fs.existsSync(file)) throw new Error(`${glyph}: no such glyph in @phosphor-icons/react`);
  const src = fs.readFileSync(file, 'utf8');

  const at = src.indexOf(`"${weight}"`);
  if (at < 0) throw new Error(`${glyph}: no ${weight} weight`);
  // Up to the start of the next weight entry, so one weight's shapes cannot bleed into the next.
  const next = src.indexOf('\n  [\n    "', at);
  const block = src.slice(at, next < 0 ? src.length : next);

  const out = [];
  const re = /createElement\(\s*"(\w+)"\s*,\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(block))) {
    const [, tag, attrs] = m;
    const d = /\bd:\s*"([^"]+)"/.exec(attrs)?.[1];
    if (tag === 'path' && d) out.push(d);
    else out.push({ tag, attrs: attrs.trim() });
  }
  return out;
}

/** The console's set, each of the app's names looked up in the app's own map. */
function consoleMap() {
  return Object.fromEntries(
    Object.entries(CONSOLE).map(([name, what]) => {
      if (typeof what !== 'string') return [name, what];
      if (!MAP[what]) throw new Error(`the console's ${name}: the app has no icon called ${what}`);
      return [name, { ...MAP[what], note: `the app’s ${what}` }];
    }),
  );
}

/** One whole generated file as text, so `--check` can compare it: a hand edit to a generated file should fail CI. */
function buildIconPaths(map) {
  const rows = [];
  const problems = [];
  for (const [name, { glyph, weight = 'regular', note }] of Object.entries(map)) {
    const found = shapes(glyph, weight);
    const odd = found.filter((s) => typeof s !== 'string');
    if (odd.length) problems.push(`${name} (${glyph}/${weight}): ${odd.map((o) => o.tag).join(', ')}`);
    rows.push({ name, glyph, weight, note, paths: found.filter((s) => typeof s === 'string') });
  }

  if (problems.length) throw new Error('these glyphs are not made of paths alone:\n  ' + problems.join('\n  '));

  const quote = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const body = rows
    .map(({ name, glyph, weight, note, paths }) => {
      const key = /^[a-z][a-zA-Z\d]*$/.test(name) ? name : `'${name}'`;
      const head = `  /** Phosphor ${glyph}${weight === 'regular' ? '' : ` (${weight})`} — ${note} */`;
      const value = paths.length === 1 ? `[${quote(paths[0])}]` : `[\n    ${paths.map(quote).join(',\n    ')},\n  ]`;
      return `${head}\n  ${key}: ${value},`;
    })
    .join('\n');

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/@phosphor-icons/react/package.json'), 'utf8'));

  // The glyphs are Phosphor's work under the MIT licence, which asks that its notice travel with every copy, and
  // this file is one. Read from the package rather than typed out, so it is the notice that came with them.
  const licence = fs
    .readFileSync(path.join(ROOT, 'node_modules/@phosphor-icons/react/LICENSE'), 'utf8')
    .replace(/\r\n/g, '\n')
    .trim()
    .split('\n')
    .map((line) => (line ? ` * ${line}` : ' *'))
    .join('\n');

  const file = `/**
 * GENERATED — do not edit by hand.
 *
 * Phosphor ${pkg.version} glyph data, extracted by
 * \`mobile/scripts/generate-icon-paths.mjs\` from the same package the browser
 * renders, so the two apps draw the same artwork. Change the mapping in that
 * script and run it again.
 *
 * The viewBox is Phosphor's own 256×256, not 24×24.
 *
 * Phosphor Icons are used under the MIT licence:
 *
${licence}
 */

/** The size of the box every path below is drawn in. */
export const ICON_VIEWBOX = 256;

export const ICON_PATHS = {
${body}
} as const;

export type IconName = keyof typeof ICON_PATHS;
`;

  return file;
}

/**
 * Compare ignoring line endings: the file is stored LF but checked out CRLF on Windows (core.autocrlf), so the
 * bytes differ by platform while the content does not.
 */
const sameContent = (a, b) => a.replace(/\r\n/g, '\n') === b.replace(/\r\n/g, '\n');

/** Only when run as a script: importing this module must not touch the disk. */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [out, map, name] of [
    [OUT, MAP, 'MAP'],
    [CONSOLE_OUT, consoleMap(), 'CONSOLE'],
  ]) {
    const built = buildIconPaths(map);
    const count = Object.keys(map).length;
    if (process.argv.includes('--check')) {
      const onDisk = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
      if (!sameContent(built, onDisk)) {
        console.error(
          `icons: ${path.relative(ROOT, out)} is not what the generator produces.\n` +
            `       Edit ${name} in mobile/scripts/generate-icon-paths.mjs and run:\n` +
            '         node mobile/scripts/generate-icon-paths.mjs',
        );
        process.exit(1);
      }
      console.log(`icons: ${count} glyphs match Phosphor.`);
    } else {
      fs.writeFileSync(out, built);
      console.log(`wrote ${count} icons to ${path.relative(ROOT, out)}`);
    }
  }
}
