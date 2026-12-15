/**
 * The app's icons, from Phosphor, named for what they mean in Hevalo so a glyph can change in one place.
 *
 * Each icon is imported from its own module, not the package barrel: dev and test serve unbundled ESM, and the barrel's
 * ~1500 re-exports took the test suite's import phase from ~20 s to over nine minutes. Each icon is made by a call
 * marked pure, so the build leaves out the icons no page uses. The icons the first screens draw are made here; those of
 * Home's wall and day sheet in icons-home.tsx and the rest in icons-more.tsx, both re-exported, so every screen imports
 * from here while the build ships each set only with the pages that draw it.
 */
import { ArrowRight } from '@phosphor-icons/react/dist/icons/ArrowRight';
import { BookOpen } from '@phosphor-icons/react/dist/icons/BookOpen';
import { BookOpenText } from '@phosphor-icons/react/dist/icons/BookOpenText';
import { Bell } from '@phosphor-icons/react/dist/icons/Bell';
import { CaretRight } from '@phosphor-icons/react/dist/icons/CaretRight';
import { Storefront } from '@phosphor-icons/react/dist/icons/Storefront';
import { Detective } from '@phosphor-icons/react/dist/icons/Detective';
import { Gear } from '@phosphor-icons/react/dist/icons/Gear';
import { Image as ImageGlyph } from '@phosphor-icons/react/dist/icons/Image';
import { List } from '@phosphor-icons/react/dist/icons/List';
import { Moon } from '@phosphor-icons/react/dist/icons/Moon';
import { SquaresFour } from '@phosphor-icons/react/dist/icons/SquaresFour';
import { Link as LinkGlyph } from '@phosphor-icons/react/dist/icons/Link';
import { Users } from '@phosphor-icons/react/dist/icons/Users';
import { Waveform } from '@phosphor-icons/react/dist/icons/Waveform';
import { X } from '@phosphor-icons/react/dist/icons/X';
import { Check } from '@phosphor-icons/react/dist/icons/Check';
import { Lock } from '@phosphor-icons/react/dist/icons/Lock';
import { CaretDown } from '@phosphor-icons/react/dist/icons/CaretDown';
import { Timer } from '@phosphor-icons/react/dist/icons/Timer';
import { UserPlus } from '@phosphor-icons/react/dist/icons/UserPlus';
import { Star } from '@phosphor-icons/react/dist/icons/Star';
import { Checks } from '@phosphor-icons/react/dist/icons/Checks';
import { MagnifyingGlass } from '@phosphor-icons/react/dist/icons/MagnifyingGlass';
import { Question } from '@phosphor-icons/react/dist/icons/Question';
import { Ticket } from '@phosphor-icons/react/dist/icons/Ticket';
import { AppleLogo } from '@phosphor-icons/react/dist/icons/AppleLogo';
import { AndroidLogo } from '@phosphor-icons/react/dist/icons/AndroidLogo';
import { coinSvg, gemSvg } from '@kurda/shared';
import { currency, drawn, named } from './icon-kit';

export { ICON_WEIGHT } from './icon-kit';
export * from './icons-home';
export * from './icons-more';

/** A solid head-and-shoulders, for an avatar with no picture behind it. */
export const PersonGlyph = /*#__PURE__*/ drawn('person-fill', 128);
export const BookIcon = /*#__PURE__*/ named(BookOpen, 22);
/** A game pad's outline: games played together, in the same soft line as the wall's actions; solid where games is chosen. */
export const GameIcon = /*#__PURE__*/ drawn('game', 22, 'game-fill');
export const PhotoIcon = /*#__PURE__*/ named(ImageGlyph, 22);
export const HeartIcon = /*#__PURE__*/ drawn('heart', 22, 'heart-fill');
/** One person: a profile, an account, you; solid on your own profile. */
export const UserIcon = /*#__PURE__*/ drawn('person', 22, 'person-fill');
/** More than one person: friends, the social panel, a group. */
export const UsersIcon = /*#__PURE__*/ named(Users, 22);
/** A parent with a child in front of them: parental controls. */
export const ParentalIcon = /*#__PURE__*/ drawn('parental', 22);
/** Zêr: a gold coin with Hevalo's deer carved into it. */
export const CoinIcon = /*#__PURE__*/ currency(coinSvg, 22);
/** Gewher: the gems learning earns, spent in the garden. */
export const GemIcon = /*#__PURE__*/ currency(gemSvg, 22);
export const TilesIcon = /*#__PURE__*/ named(SquaresFour, 22);
/** The Last Letter: a chain of words, each holding on to the one before. */
export const ChainIcon = /*#__PURE__*/ named(LinkGlyph, 22);
/** Impostor, where one player only pretends to know the word. */
export const ImpostorIcon = /*#__PURE__*/ named(Detective, 22);
export const WaveformIcon = /*#__PURE__*/ named(Waveform, 22);

export const CheckIcon = /*#__PURE__*/ named(Check, 22, 'bold');
/** Not open yet: a lesson or skill the course has not reached. */
export const LockIcon = /*#__PURE__*/ named(Lock, 22);
export const ChevronIcon = /*#__PURE__*/ named(CaretRight, 18);
/** The paper plane, as for sending: one picture for passing something on, on every platform. */
export const ShareIcon = /*#__PURE__*/ drawn('share', 22, 'send-fill');
/** Sending to a person, and Messages. */
export const SendIcon = /*#__PURE__*/ drawn('send', 22, 'send-fill');
/** Starting a post. */
export const PostIcon = /*#__PURE__*/ drawn('post', 22);
export const MenuIcon = /*#__PURE__*/ named(List, 22);
export const CloseIcon = /*#__PURE__*/ named(X, 22);
export const MoonIcon = /*#__PURE__*/ named(Moon, 20);
export const GearIcon = /*#__PURE__*/ named(Gear, 20);
export const ArrowIcon = /*#__PURE__*/ named(ArrowRight, 18);

export const BookmarkIcon = /*#__PURE__*/ drawn('bookmark', 22, 'bookmark-fill');
/** The bookmark struck through: taken out of saved. */
export const BookmarkOffIcon = /*#__PURE__*/ drawn('bookmark-off', 22);
export const BellIcon = /*#__PURE__*/ named(Bell, 22);
/** One bubble: a conversation, whether it has two people or ten. */
export const ChatsIcon = /*#__PURE__*/ drawn('chat', 22);
/** The dictionary: an open book with lines of text, unlike Learn's plain `BookOpen`. */
export const DictionaryIcon = /*#__PURE__*/ named(BookOpenText, 22);

/* ---- The shell: one glyph per destination ---- */
/** The wall, where you land; solid while you are on it. */
export const HomeIcon = /*#__PURE__*/ drawn('home', 22, 'home-fill');
export const ShopIcon = /*#__PURE__*/ named(Storefront, 22);

/** A star you can choose, filled once chosen. */
export const StarIcon = /*#__PURE__*/ named(Star, 36);

/* Playing with friends: a question's clock, and inviting a friend. */
export const TimerIcon = /*#__PURE__*/ named(Timer, 20);
export const InviteIcon = /*#__PURE__*/ named(UserPlus, 22);
/** A lobby's join code. */
export const TicketIcon = /*#__PURE__*/ named(Ticket, 20);
export const CaretDownIcon = /*#__PURE__*/ named(CaretDown, 16);

/* Marking every notification read. */
export const ReadAllIcon = /*#__PURE__*/ named(Checks, 18);

/** The search glass. */
export const SearchIcon = /*#__PURE__*/ named(MagnifyingGlass, 18);

/** A question mark, for help. */
export const HelpIcon = /*#__PURE__*/ named(Question, 22);

/* The two phone platforms, solid as their own marks are, for the buttons that say the apps are coming (landing/AppSoon). */
export const IosIcon = /*#__PURE__*/ named(AppleLogo, 20, 'fill');
export const AndroidIcon = /*#__PURE__*/ named(AndroidLogo, 20, 'fill');
