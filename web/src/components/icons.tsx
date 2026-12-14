/**
 * The app's icons, from Phosphor, named for what they mean in Hevalo so a glyph can change in one place.
 *
 * Each icon is imported from its own module, not the package barrel: dev and test serve unbundled ESM, and the barrel's
 * ~1500 re-exports took the test suite's import phase from ~20 s to over nine minutes. Each icon is made by a call
 * marked pure, so the build leaves out the icons no page uses.
 */
import { ArrowRight } from '@phosphor-icons/react/dist/icons/ArrowRight';
import { At } from '@phosphor-icons/react/dist/icons/At';
import { ArrowUUpLeft } from '@phosphor-icons/react/dist/icons/ArrowUUpLeft';
import { MagicWand } from '@phosphor-icons/react/dist/icons/MagicWand';
import { SlidersHorizontal } from '@phosphor-icons/react/dist/icons/SlidersHorizontal';
import { ArrowUUpRight } from '@phosphor-icons/react/dist/icons/ArrowUUpRight';
import { Crop } from '@phosphor-icons/react/dist/icons/Crop';
import { Pencil } from '@phosphor-icons/react/dist/icons/Pencil';
import { Palette } from '@phosphor-icons/react/dist/icons/Palette';
import { BookOpen } from '@phosphor-icons/react/dist/icons/BookOpen';
import { BookOpenText } from '@phosphor-icons/react/dist/icons/BookOpenText';
import { Bell } from '@phosphor-icons/react/dist/icons/Bell';
import { BellSlash } from '@phosphor-icons/react/dist/icons/BellSlash';
import { CalendarBlank } from '@phosphor-icons/react/dist/icons/CalendarBlank';
import { CaretRight } from '@phosphor-icons/react/dist/icons/CaretRight';
import { Eye } from '@phosphor-icons/react/dist/icons/Eye';
import { EyeSlash } from '@phosphor-icons/react/dist/icons/EyeSlash';
import { SpeakerSimpleSlash } from '@phosphor-icons/react/dist/icons/SpeakerSimpleSlash';
import { Newspaper } from '@phosphor-icons/react/dist/icons/Newspaper';
import { Storefront } from '@phosphor-icons/react/dist/icons/Storefront';
import { DotsThree } from '@phosphor-icons/react/dist/icons/DotsThree';
import { Prohibit } from '@phosphor-icons/react/dist/icons/Prohibit';
import { Detective } from '@phosphor-icons/react/dist/icons/Detective';
import { ArrowsLeftRight } from '@phosphor-icons/react/dist/icons/ArrowsLeftRight';
import { Flag } from '@phosphor-icons/react/dist/icons/Flag';
import { SignOut } from '@phosphor-icons/react/dist/icons/SignOut';
import { Gear } from '@phosphor-icons/react/dist/icons/Gear';
import { LinkSimple } from '@phosphor-icons/react/dist/icons/LinkSimple';
import { Image as ImageGlyph } from '@phosphor-icons/react/dist/icons/Image';
import { List } from '@phosphor-icons/react/dist/icons/List';
import { Moon } from '@phosphor-icons/react/dist/icons/Moon';
import { PenNib } from '@phosphor-icons/react/dist/icons/PenNib';
import { Plus } from '@phosphor-icons/react/dist/icons/Plus';
import { Minus } from '@phosphor-icons/react/dist/icons/Minus';
import { SquaresFour } from '@phosphor-icons/react/dist/icons/SquaresFour';
import { Link as LinkGlyph } from '@phosphor-icons/react/dist/icons/Link';
import { TextAa } from '@phosphor-icons/react/dist/icons/TextAa';
import { Trash } from '@phosphor-icons/react/dist/icons/Trash';
import { Trophy } from '@phosphor-icons/react/dist/icons/Trophy';
import { Users } from '@phosphor-icons/react/dist/icons/Users';
import { QrCode } from '@phosphor-icons/react/dist/icons/QrCode';
import { Waveform } from '@phosphor-icons/react/dist/icons/Waveform';
import { X } from '@phosphor-icons/react/dist/icons/X';
import { Play } from '@phosphor-icons/react/dist/icons/Play';
import { Microphone } from '@phosphor-icons/react/dist/icons/Microphone';
import { SpeakerHigh } from '@phosphor-icons/react/dist/icons/SpeakerHigh';
import { Check } from '@phosphor-icons/react/dist/icons/Check';
import { Lock } from '@phosphor-icons/react/dist/icons/Lock';
// Stories and playing with friends.
import { CaretDown } from '@phosphor-icons/react/dist/icons/CaretDown';
import { Copy } from '@phosphor-icons/react/dist/icons/Copy';
import { Smiley } from '@phosphor-icons/react/dist/icons/Smiley';
import { Crown } from '@phosphor-icons/react/dist/icons/Crown';
import { Headphones } from '@phosphor-icons/react/dist/icons/Headphones';
import { Pause } from '@phosphor-icons/react/dist/icons/Pause';
import { Stop } from '@phosphor-icons/react/dist/icons/Stop';
import { SkipBack } from '@phosphor-icons/react/dist/icons/SkipBack';
import { SkipForward } from '@phosphor-icons/react/dist/icons/SkipForward';
import { Timer } from '@phosphor-icons/react/dist/icons/Timer';
import { UserPlus } from '@phosphor-icons/react/dist/icons/UserPlus';
import { UserMinus } from '@phosphor-icons/react/dist/icons/UserMinus';
// Peyvok's delete key, the rating box's stars.
import { Backspace } from '@phosphor-icons/react/dist/icons/Backspace';
import { Star } from '@phosphor-icons/react/dist/icons/Star';
// Leagues and badges: a zone moving up or down, a safe week's shield, a badge's medal.
import { ArrowDown } from '@phosphor-icons/react/dist/icons/ArrowDown';
import { ArrowUp } from '@phosphor-icons/react/dist/icons/ArrowUp';
import { Medal } from '@phosphor-icons/react/dist/icons/Medal';
import { ShieldCheck } from '@phosphor-icons/react/dist/icons/ShieldCheck';
import { HandHeart } from '@phosphor-icons/react/dist/icons/HandHeart';
import { Checks } from '@phosphor-icons/react/dist/icons/Checks';
import { Sparkle } from '@phosphor-icons/react/dist/icons/Sparkle';
import { Plant } from '@phosphor-icons/react/dist/icons/Plant';
// A lesson's results: XP earned, and how many were right first time.
import { Lightning } from '@phosphor-icons/react/dist/icons/Lightning';
import { Snowflake } from '@phosphor-icons/react/dist/icons/Snowflake';
import { Target } from '@phosphor-icons/react/dist/icons/Target';
// Shop items by kind: a tag, a frame, and the search over all of them.
import { Tag } from '@phosphor-icons/react/dist/icons/Tag';
import { FrameCorners } from '@phosphor-icons/react/dist/icons/FrameCorners';
import { MagnifyingGlass } from '@phosphor-icons/react/dist/icons/MagnifyingGlass';
import { ArrowsDownUp } from '@phosphor-icons/react/dist/icons/ArrowsDownUp';
// Narrowing the wall to one kind of post.
import { Funnel } from '@phosphor-icons/react/dist/icons/Funnel';
// Starting a conversation.
import { NotePencil } from '@phosphor-icons/react/dist/icons/NotePencil';
// Detective's board
import { PushPin } from '@phosphor-icons/react/dist/icons/PushPin';
import { Notebook } from '@phosphor-icons/react/dist/icons/Notebook';
import { Ear } from '@phosphor-icons/react/dist/icons/Ear';
import { Note } from '@phosphor-icons/react/dist/icons/Note';
import { ChatText } from '@phosphor-icons/react/dist/icons/ChatText';
import { Lightbulb } from '@phosphor-icons/react/dist/icons/Lightbulb';
import { Gavel } from '@phosphor-icons/react/dist/icons/Gavel';
// Signed-in devices, by kind.
import { DeviceMobile } from '@phosphor-icons/react/dist/icons/DeviceMobile';
import { DeviceTablet } from '@phosphor-icons/react/dist/icons/DeviceTablet';
import { Laptop } from '@phosphor-icons/react/dist/icons/Laptop';
import { Devices } from '@phosphor-icons/react/dist/icons/Devices';
// Settings, one glyph per row.
import { Translate } from '@phosphor-icons/react/dist/icons/Translate';
import { CircleHalf } from '@phosphor-icons/react/dist/icons/CircleHalf';
import { Keyboard } from '@phosphor-icons/react/dist/icons/Keyboard';
import { DownloadSimple } from '@phosphor-icons/react/dist/icons/DownloadSimple';
import { EnvelopeSimple } from '@phosphor-icons/react/dist/icons/EnvelopeSimple';
import { Scales } from '@phosphor-icons/react/dist/icons/Scales';
import { Copyright } from '@phosphor-icons/react/dist/icons/Copyright';
import { Question } from '@phosphor-icons/react/dist/icons/Question';
import { Key } from '@phosphor-icons/react/dist/icons/Key';
import { Ticket } from '@phosphor-icons/react/dist/icons/Ticket';
import { UserCircle } from '@phosphor-icons/react/dist/icons/UserCircle';
import { PaintBrush } from '@phosphor-icons/react/dist/icons/PaintBrush';
import { PaintBrushBroad } from '@phosphor-icons/react/dist/icons/PaintBrushBroad';
import { Pen } from '@phosphor-icons/react/dist/icons/Pen';
import { Highlighter } from '@phosphor-icons/react/dist/icons/Highlighter';
import { PencilSimple } from '@phosphor-icons/react/dist/icons/PencilSimple';
import { Scribble } from '@phosphor-icons/react/dist/icons/Scribble';
import { Eraser } from '@phosphor-icons/react/dist/icons/Eraser';
import { Swatches } from '@phosphor-icons/react/dist/icons/Swatches';
import { Sticker } from '@phosphor-icons/react/dist/icons/Sticker';
// The phone platforms, on the front page's download buttons.
import { AppleLogo } from '@phosphor-icons/react/dist/icons/AppleLogo';
import { AndroidLogo } from '@phosphor-icons/react/dist/icons/AndroidLogo';
// What a lesson on the road is: new words, a conversation, or practice.
import { ChatsCircle } from '@phosphor-icons/react/dist/icons/ChatsCircle';
import { Stamp } from '@phosphor-icons/react/dist/icons/Stamp';
import { Barbell } from '@phosphor-icons/react/dist/icons/Barbell';
// A post's camera and poll tools, quoting a post, and a post open to anyone's replies.
import { Camera } from '@phosphor-icons/react/dist/icons/Camera';
import { ChartBarHorizontal } from '@phosphor-icons/react/dist/icons/ChartBarHorizontal';
import { Quotes } from '@phosphor-icons/react/dist/icons/Quotes';
import { GlobeSimple } from '@phosphor-icons/react/dist/icons/GlobeSimple';
import type { Icon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { HEVALO_GLYPHS, coinSvg, gemSvg, waterDropSvg, type CurrencyOptions, type HevaloGlyph } from '@kurda/shared';
import type { IconWeightUsed } from '../lib/iconWeights';

/** `regular` is closest to the 1.7px strokes of the earlier hand-drawn set. */
export const ICON_WEIGHT: IconWeightUsed = 'regular';

interface P {
  size?: number;
  className?: string;
  /** Only the weights the build keeps (lib/iconWeights.ts). */
  weight?: IconWeightUsed;
}

/** Name an icon for what it means here, so the glyph can change in one place. */
function named(Glyph: Icon, fallbackSize: number, defaultWeight: IconWeightUsed = ICON_WEIGHT) {
  return function NamedIcon({ size = fallbackSize, className, weight = defaultWeight }: P): React.JSX.Element {
    // The weight is marked on the drawing so a bold button can thicken its line to match its words (ui.css).
    return <Glyph size={size} className={className} weight={weight} data-weight={weight} aria-hidden />;
  };
}

/**
 * The currency drawn in colour (shared `coinSvg`), so it looks the same on every surface and on the phone.
 * Decorative, since the amount beside it says what it is.
 */
function currency(draw: (opts: CurrencyOptions) => string, fallbackSize: number) {
  return function CurrencyIcon({ size = fallbackSize, className }: P): React.JSX.Element {
    // Drawn untitled: it stands beside its amount and is hidden from screen readers, so a title would only be stray text.
    const markup = useMemo(() => ({ __html: draw({ size, title: '' }) }), [size]);
    return (
      <span
        className={`currency-icon${className ? ` ${className}` : ''}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
        dangerouslySetInnerHTML={markup}
      />
    );
  };
}

/**
 * One of Hevalo's own glyphs (shared `HEVALO_GLYPHS`), drawn as the family's are: in the text's colour, hidden from
 * readers. `fill` draws its solid partner where it has one, and `bold` thickens the line by half, as on the phone.
 */
function drawn(glyph: HevaloGlyph, fallbackSize: number, solid?: HevaloGlyph) {
  return function DrawnIcon({ size = fallbackSize, className, weight = ICON_WEIGHT }: P): React.JSX.Element {
    const shape = weight === 'fill' && solid ? solid : glyph;
    const bold = weight === 'bold' ? { stroke: 'currentColor', strokeWidth: 8, strokeLinejoin: 'round' as const } : null;
    return (
      <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" className={className} data-weight={weight} aria-hidden="true" focusable="false">
        {HEVALO_GLYPHS[shape].map((d) => (
          <path key={d} d={d} {...bold} />
        ))}
      </svg>
    );
  };
}

/** A solid head-and-shoulders, for an avatar with no picture behind it. */
export const PersonGlyph = /*#__PURE__*/ drawn('person-fill', 128);

export const BookIcon = /*#__PURE__*/ named(BookOpen, 22);
export const FeatherIcon = /*#__PURE__*/ named(PenNib, 22);
/** A game pad's outline: games played together, in the same soft line as the wall's actions; solid where games is chosen. */
export const GameIcon = /*#__PURE__*/ drawn('game', 22, 'game-fill');
export const PhotoIcon = /*#__PURE__*/ named(ImageGlyph, 22);
export const HeartIcon = /*#__PURE__*/ drawn('heart', 22, 'heart-fill');
export const CommentIcon = /*#__PURE__*/ drawn('chat', 22);
export const TrophyIcon = /*#__PURE__*/ named(Trophy, 22);
/** One person: a profile, an account, you; solid on your own profile. */
export const UserIcon = /*#__PURE__*/ drawn('person', 22, 'person-fill');
/** More than one person: friends, the social panel, a group. */
export const UsersIcon = /*#__PURE__*/ named(Users, 22);
/** Two people with a plus: starting a group. */
export const GroupAddIcon = /*#__PURE__*/ drawn('people-add', 22);
/** A parent with a child in front of them: parental controls. */
export const ParentalIcon = /*#__PURE__*/ drawn('parental', 22);
/** A streak, drawn as a flame as on the phone. */
/** A streak freeze, which keeps a missed day, as on the phone. */
export const IceIcon = /*#__PURE__*/ named(Snowflake, 22);
/** Zêr: a gold coin with Hevalo's deer carved into it. */
export const CoinIcon = /*#__PURE__*/ currency(coinSvg, 22);
/** Gewher: the gems learning earns, spent in the garden. */
export const GemIcon = /*#__PURE__*/ currency(gemSvg, 22);
/** A drop of the water lessons bring, poured over the garden. */
export const WaterIcon = /*#__PURE__*/ currency(waterDropSvg, 22);
export const TilesIcon = /*#__PURE__*/ named(SquaresFour, 22);
/** The Last Letter: a chain of words, each holding on to the one before. */
export const ChainIcon = /*#__PURE__*/ named(LinkGlyph, 22);
/** Impostor, where one player only pretends to know the word. */
export const ImpostorIcon = /*#__PURE__*/ named(Detective, 22);
/** A player moved to the other team. */
export const SwapIcon = /*#__PURE__*/ named(ArrowsLeftRight, 18);
/** Choosing how something of yours looks, such as the bird that carries your letters. */
export const PaletteIcon = /*#__PURE__*/ named(Palette, 18);
export const WaveformIcon = /*#__PURE__*/ named(Waveform, 22);
/* The landing page's pictures of a lesson: a clip to play, a word to say. */
export const PlayIcon = /*#__PURE__*/ named(Play, 22, 'fill');
export const MicIcon = /*#__PURE__*/ named(Microphone, 22);
export const SpeakerIcon = /*#__PURE__*/ named(SpeakerHigh, 22);
export const CheckIcon = /*#__PURE__*/ named(Check, 22, 'bold');
/** Not open yet: a lesson or skill the course has not reached. */
export const LockIcon = /*#__PURE__*/ named(Lock, 22);
export const ChevronIcon = /*#__PURE__*/ named(CaretRight, 18);
/** A box under a lid with a bow: a gift, in the wall's soft line. */
export const GiftIcon = /*#__PURE__*/ drawn('gift', 22);
/** The paper plane, as for sending: one picture for passing something on, on every platform. */
export const ShareIcon = /*#__PURE__*/ drawn('share', 22, 'send-fill');
/** The address of a thing, for copying. */
export const LinkIcon = /*#__PURE__*/ named(LinkSimple, 22);
/** Your friend code, the one a friend scans to find you. */
export const QrCodeIcon = /*#__PURE__*/ named(QrCode, 22);
/** Sending to a person, and Messages. */
export const SendIcon = /*#__PURE__*/ drawn('send', 22, 'send-fill');
/** Posting it again on your own wall. */
export const RepostIcon = /*#__PURE__*/ drawn('repost', 22);
/** Reposted: the arrows with a tick inside. */
export const RepostedIcon = /*#__PURE__*/ drawn('repost-done', 22);
/** Starting a post. */
export const PostIcon = /*#__PURE__*/ drawn('post', 22);
/** Taking a picture with the device's camera for a post. */
export const CameraIcon = /*#__PURE__*/ named(Camera, 22);
/** A poll under a post's words: a few bars of different lengths. */
export const PollIcon = /*#__PURE__*/ named(ChartBarHorizontal, 22);
/** Quoting a post in one of your own. */
export const QuoteIcon = /*#__PURE__*/ named(Quotes, 22);
/** Open to everyone, such as a post anyone may reply to. */
export const GlobeIcon = /*#__PURE__*/ named(GlobeSimple, 22);
export const MenuIcon = /*#__PURE__*/ named(List, 22);
export const CloseIcon = /*#__PURE__*/ named(X, 22);
export const MoonIcon = /*#__PURE__*/ named(Moon, 20);
export const GearIcon = /*#__PURE__*/ named(Gear, 20);
export const ArrowIcon = /*#__PURE__*/ named(ArrowRight, 18);
export const UndoIcon = /*#__PURE__*/ named(ArrowUUpLeft, 18);
export const RedoIcon = /*#__PURE__*/ named(ArrowUUpRight, 18);
export const CropIcon = /*#__PURE__*/ named(Crop, 22);
/* A look applied to the whole picture, and the dials behind it. */
export const FilterIcon = /*#__PURE__*/ named(MagicWand, 22);
export const SlidersIcon = /*#__PURE__*/ named(SlidersHorizontal, 22);
export const DrawIcon = /*#__PURE__*/ named(Pencil, 22);
/** Something written that can be corrected, such as the address a code was sent to. */
export const EditIcon = /*#__PURE__*/ named(Pencil, 22);
export const BookmarkIcon = /*#__PURE__*/ drawn('bookmark', 22, 'bookmark-fill');
/** The bookmark struck through: taken out of saved. */
export const BookmarkOffIcon = /*#__PURE__*/ drawn('bookmark-off', 22);
export const BellIcon = /*#__PURE__*/ named(Bell, 22);
/** A conversation that does not buzz the phone. */
export const BellSlashIcon = /*#__PURE__*/ named(BellSlash, 22);
/** One bubble: a conversation, whether it has two people or ten. */
export const ChatsIcon = /*#__PURE__*/ drawn('chat', 22);
export const TextIcon = /*#__PURE__*/ named(TextAa, 22);
/** The dictionary: an open book with lines of text, unlike Learn's plain `BookOpen`. */
export const DictionaryIcon = /*#__PURE__*/ named(BookOpenText, 22);
/** The days of the week, among the words to learn. */
export const CalendarIcon = /*#__PURE__*/ named(CalendarBlank, 22);
/** Throwing something away, always behind a confirm. */
export const TrashIcon = /*#__PURE__*/ named(Trash, 22);
export const PlusIcon = /*#__PURE__*/ named(Plus, 22);
export const MinusIcon = /*#__PURE__*/ named(Minus, 22);

/* ---- The shell: one glyph per destination ---- */
/** The wall, where you land; solid while you are on it. */
export const HomeIcon = /*#__PURE__*/ drawn('home', 22, 'home-fill');
/** The community wall: a page of what everyone wrote. */
export const WallIcon = /*#__PURE__*/ named(Newspaper, 22);
export const ShopIcon = /*#__PURE__*/ named(Storefront, 22);
export const SignOutIcon = /*#__PURE__*/ named(SignOut, 22);
/* The quiet menu on somebody else's profile: block, report. */
export const MoreIcon = /*#__PURE__*/ named(DotsThree, 22);
export const BlockIcon = /*#__PURE__*/ named(Prohibit, 22);
export const FlagIcon = /*#__PURE__*/ named(Flag, 22);
/** Fewer posts like this one on the wall. */
export const NotInterestedIcon = /*#__PURE__*/ named(EyeSlash, 22);
/** Someone whose posts stay off your wall, without them being told. */
export const MuteIcon = /*#__PURE__*/ named(SpeakerSimpleSlash, 22);
/* Peyvok's delete key; a star you can choose, filled once chosen. */
export const BackspaceIcon = /*#__PURE__*/ named(Backspace, 22);
export const StarIcon = /*#__PURE__*/ named(Star, 36);

/* Stories and playing with friends: a story read aloud, its player's keys, a question's clock, the host of a game,
   inviting a friend. */
export const HeadphonesIcon = /*#__PURE__*/ named(Headphones, 22);
export const PauseIcon = /*#__PURE__*/ named(Pause, 22, 'fill');
/** Stops a lesson's conversation, which then restarts from the top; not a pause. */
export const StopIcon = /*#__PURE__*/ named(Stop, 22, 'fill');
export const PreviousIcon = /*#__PURE__*/ named(SkipBack, 20, 'fill');
export const NextIcon = /*#__PURE__*/ named(SkipForward, 20, 'fill');
export const TimerIcon = /*#__PURE__*/ named(Timer, 20);
export const HostIcon = /*#__PURE__*/ named(Crown, 16, 'fill');
/** Hevalo+, on its own button. */
export const MembersIcon = /*#__PURE__*/ named(Crown, 22, 'fill');
export const InviteIcon = /*#__PURE__*/ named(UserPlus, 22);
// Taking someone out of a group.
export const RemovePersonIcon = /*#__PURE__*/ named(UserMinus, 22);
export const CopyIcon = /*#__PURE__*/ named(Copy, 20);
/** Reacting to a message with an emoji. */
export const ReactIcon = /*#__PURE__*/ named(Smiley, 20);
/** A lobby's join code. */
export const TicketIcon = /*#__PURE__*/ named(Ticket, 20);
export const CaretDownIcon = /*#__PURE__*/ named(CaretDown, 16);

/* Leagues and badges: a league row moving up or down shows an arrow as well as a word, a safe week a shield. */
export const UpIcon = /*#__PURE__*/ named(ArrowUp, 14, 'bold');
export const DownIcon = /*#__PURE__*/ named(ArrowDown, 14, 'bold');
export const ShieldIcon = /*#__PURE__*/ named(ShieldCheck, 14, 'fill');
export const MedalIcon = /*#__PURE__*/ named(Medal, 22);
/* A notice about your account's safety: a report answered, a decision, an appeal. */
export const SafetyIcon = /*#__PURE__*/ named(ShieldCheck, 22);
/* A caring message with a helpline. */
export const CareIcon = /*#__PURE__*/ named(HandHeart, 22);
/* Marking every notification read. */
export const ReadAllIcon = /*#__PURE__*/ named(Checks, 18);
export const SparkleIcon = /*#__PURE__*/ named(Sparkle, 16, 'fill');
/** Settings → Calm garden. */
export const PlantIcon = /*#__PURE__*/ named(Plant, 22);
export const XpIcon = /*#__PURE__*/ named(Lightning, 22, 'fill');
export const AccuracyIcon = /*#__PURE__*/ named(Target, 22, 'bold');

/* Shop items by kind (shop/ItemBrowser), standing in for one without a picture, and the search glass. */
export const TagIcon = /*#__PURE__*/ named(Tag, 22);
export const FrameIcon = /*#__PURE__*/ named(FrameCorners, 22);
export const SearchIcon = /*#__PURE__*/ named(MagnifyingGlass, 18);
/** The sort select's glyph in place of its word on a phone. */
export const SortIcon = /*#__PURE__*/ named(ArrowsDownUp, 18);
/** A sort and filter panel's funnel: outlined while nothing is narrowed, filled while something is. */
export const FunnelIcon = /*#__PURE__*/ named(Funnel, 20);
/** A new conversation, beside the list of them. */
export const NewMessageIcon = /*#__PURE__*/ named(NotePencil, 22);

/* Detective: a pinned card, the notebook, the kinds of card (overheard, a note, a statement; a message is the envelope
   above), a bought hint, the accusation. */
export const PinIcon = /*#__PURE__*/ named(PushPin, 20, 'fill');
export const NotebookIcon = /*#__PURE__*/ named(Notebook, 22);
export const OverheardIcon = /*#__PURE__*/ named(Ear, 18);
export const NoteIcon = /*#__PURE__*/ named(Note, 18);
export const StatementIcon = /*#__PURE__*/ named(ChatText, 18);
export const HintIcon = /*#__PURE__*/ named(Lightbulb, 20);
export const AccuseIcon = /*#__PURE__*/ named(Gavel, 22);

/* A signed-in device in Settings, by what its name says it is; two screens for one that says nothing. */
export const PhoneIcon = /*#__PURE__*/ named(DeviceMobile, 22);
export const TabletIcon = /*#__PURE__*/ named(DeviceTablet, 22);
export const ComputerIcon = /*#__PURE__*/ named(Laptop, 22);
export const DeviceIcon = /*#__PURE__*/ named(Devices, 22);

/* Settings rows: language, appearance, keyboard, your data, the rules, contact. */
export const LanguageIcon = /*#__PURE__*/ named(Translate, 22);
export const ThemeIcon = /*#__PURE__*/ named(CircleHalf, 22);
export const KeyboardIcon = /*#__PURE__*/ named(Keyboard, 22);
export const DownloadIcon = /*#__PURE__*/ named(DownloadSimple, 22);
export const MailIcon = /*#__PURE__*/ named(EnvelopeSimple, 22);
export const RulesIcon = /*#__PURE__*/ named(Scales, 22);
export const CopyrightIcon = /*#__PURE__*/ named(Copyright, 22);
export const HelpIcon = /*#__PURE__*/ named(Question, 22);
export const KeyIcon = /*#__PURE__*/ named(Key, 22);
export const ProfileIcon = /*#__PURE__*/ named(UserCircle, 22);
/** A username, written after this sign. */
export const AtIcon = /*#__PURE__*/ named(At, 22);
/** The account's standing: a tier's shield in outline at a row's size. */
export const StandingIcon = /*#__PURE__*/ named(ShieldCheck, 22);

/* A letter's paper (letters/LetterComposer): drawing on it with a fine pen, a broad brush, a see-through marker, a
   pencil or a crayon, rubbing lines out, sticking stickers on, and choosing its lines, colour and ink. */
export const PaintIcon = /*#__PURE__*/ named(PaintBrush, 18);
export const PenIcon = /*#__PURE__*/ named(Pen, 18);
export const BrushIcon = /*#__PURE__*/ named(PaintBrushBroad, 18);
export const MarkerIcon = /*#__PURE__*/ named(Highlighter, 18);
export const PencilIcon = /*#__PURE__*/ named(PencilSimple, 18);
export const CrayonIcon = /*#__PURE__*/ named(Scribble, 18);
export const EraserIcon = /*#__PURE__*/ named(Eraser, 18);
export const PaperIcon = /*#__PURE__*/ named(Swatches, 18);
export const StickerIcon = /*#__PURE__*/ named(Sticker, 18);

/* The two phone platforms, solid as their own marks are, for the buttons that say the apps are coming (landing/AppSoon). */
export const IosIcon = /*#__PURE__*/ named(AppleLogo, 20, 'fill');
export const AndroidIcon = /*#__PURE__*/ named(AndroidLogo, 20, 'fill');
/* What the lesson the road's stop to do now opens is, on its face: letters for new words, a conversation, a workout. */
export const WordsIcon = /*#__PURE__*/ named(TextAa, 34, 'fill');
export const TalkIcon = /*#__PURE__*/ named(ChatsCircle, 34, 'fill');
export const PracticeIcon = /*#__PURE__*/ named(Barbell, 34, 'fill');
/** The stamp that presses a finished topic's wax seal on the road. */
export const StampIcon = /*#__PURE__*/ named(Stamp, 96, 'fill');

/** Show or hide a password: one icon with two states, so it keeps its place. */
export function EyeIcon({ size = 19, off = false, className }: P & { off?: boolean }): React.JSX.Element {
  const Glyph = off ? EyeSlash : Eye;
  return <Glyph size={size} className={className} weight={ICON_WEIGHT} data-weight={ICON_WEIGHT} aria-hidden />;
}
