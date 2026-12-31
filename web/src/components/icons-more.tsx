/** The icons only later pages draw, re-exported by icons.tsx so the first download leaves them out. */
import { At } from '@phosphor-icons/react/dist/icons/At';
import { ArrowUUpLeft } from '@phosphor-icons/react/dist/icons/ArrowUUpLeft';
import { MagicWand } from '@phosphor-icons/react/dist/icons/MagicWand';
import { SlidersHorizontal } from '@phosphor-icons/react/dist/icons/SlidersHorizontal';
import { ArrowUUpRight } from '@phosphor-icons/react/dist/icons/ArrowUUpRight';
import { Crop } from '@phosphor-icons/react/dist/icons/Crop';
import { Pencil } from '@phosphor-icons/react/dist/icons/Pencil';
import { Palette } from '@phosphor-icons/react/dist/icons/Palette';
import { BellSlash } from '@phosphor-icons/react/dist/icons/BellSlash';
import { CalendarBlank } from '@phosphor-icons/react/dist/icons/CalendarBlank';
import { Eye } from '@phosphor-icons/react/dist/icons/Eye';
import { EyeSlash } from '@phosphor-icons/react/dist/icons/EyeSlash';
import { Newspaper } from '@phosphor-icons/react/dist/icons/Newspaper';
import { ArrowsLeftRight } from '@phosphor-icons/react/dist/icons/ArrowsLeftRight';
import { PenNib } from '@phosphor-icons/react/dist/icons/PenNib';
import { Minus } from '@phosphor-icons/react/dist/icons/Minus';
import { TextAa } from '@phosphor-icons/react/dist/icons/TextAa';
import { Trophy } from '@phosphor-icons/react/dist/icons/Trophy';
import { Coins } from '@phosphor-icons/react/dist/icons/Coins';
import { QrCode } from '@phosphor-icons/react/dist/icons/QrCode';
import { Play } from '@phosphor-icons/react/dist/icons/Play';
import { Microphone } from '@phosphor-icons/react/dist/icons/Microphone';
import { SpeakerHigh } from '@phosphor-icons/react/dist/icons/SpeakerHigh';
import { Smiley } from '@phosphor-icons/react/dist/icons/Smiley';
import { Crown } from '@phosphor-icons/react/dist/icons/Crown';
import { Headphones } from '@phosphor-icons/react/dist/icons/Headphones';
import { Pause } from '@phosphor-icons/react/dist/icons/Pause';
import { Stop } from '@phosphor-icons/react/dist/icons/Stop';
import { SkipBack } from '@phosphor-icons/react/dist/icons/SkipBack';
import { SkipForward } from '@phosphor-icons/react/dist/icons/SkipForward';
import { UserMinus } from '@phosphor-icons/react/dist/icons/UserMinus';
import { Backspace } from '@phosphor-icons/react/dist/icons/Backspace';
import { ArrowDown } from '@phosphor-icons/react/dist/icons/ArrowDown';
import { ArrowUp } from '@phosphor-icons/react/dist/icons/ArrowUp';
import { Medal } from '@phosphor-icons/react/dist/icons/Medal';
import { ShieldCheck } from '@phosphor-icons/react/dist/icons/ShieldCheck';
import { HandHeart } from '@phosphor-icons/react/dist/icons/HandHeart';
import { Plant } from '@phosphor-icons/react/dist/icons/Plant';
import { Target } from '@phosphor-icons/react/dist/icons/Target';
import { NotePencil } from '@phosphor-icons/react/dist/icons/NotePencil';
import { PushPin } from '@phosphor-icons/react/dist/icons/PushPin';
import { Notebook } from '@phosphor-icons/react/dist/icons/Notebook';
import { Ear } from '@phosphor-icons/react/dist/icons/Ear';
import { Note } from '@phosphor-icons/react/dist/icons/Note';
import { ChatText } from '@phosphor-icons/react/dist/icons/ChatText';
import { Lightbulb } from '@phosphor-icons/react/dist/icons/Lightbulb';
import { Gavel } from '@phosphor-icons/react/dist/icons/Gavel';
import { DeviceMobile } from '@phosphor-icons/react/dist/icons/DeviceMobile';
import { DeviceTablet } from '@phosphor-icons/react/dist/icons/DeviceTablet';
import { Laptop } from '@phosphor-icons/react/dist/icons/Laptop';
import { Devices } from '@phosphor-icons/react/dist/icons/Devices';
import { Translate } from '@phosphor-icons/react/dist/icons/Translate';
import { CircleHalf } from '@phosphor-icons/react/dist/icons/CircleHalf';
import { Keyboard } from '@phosphor-icons/react/dist/icons/Keyboard';
import { DownloadSimple } from '@phosphor-icons/react/dist/icons/DownloadSimple';
import { EnvelopeSimple } from '@phosphor-icons/react/dist/icons/EnvelopeSimple';
import { Scales } from '@phosphor-icons/react/dist/icons/Scales';
import { Copyright } from '@phosphor-icons/react/dist/icons/Copyright';
import { Key } from '@phosphor-icons/react/dist/icons/Key';
import { UserCircle } from '@phosphor-icons/react/dist/icons/UserCircle';
import { PaintBrush } from '@phosphor-icons/react/dist/icons/PaintBrush';
import { PaintBrushBroad } from '@phosphor-icons/react/dist/icons/PaintBrushBroad';
import { Pen } from '@phosphor-icons/react/dist/icons/Pen';
import { Drop } from '@phosphor-icons/react/dist/icons/Drop';
import { Highlighter } from '@phosphor-icons/react/dist/icons/Highlighter';
import { PencilSimple } from '@phosphor-icons/react/dist/icons/PencilSimple';
import { Scribble } from '@phosphor-icons/react/dist/icons/Scribble';
import { Eraser } from '@phosphor-icons/react/dist/icons/Eraser';
import { Swatches } from '@phosphor-icons/react/dist/icons/Swatches';
import { Sticker } from '@phosphor-icons/react/dist/icons/Sticker';
import { ChatsCircle } from '@phosphor-icons/react/dist/icons/ChatsCircle';
import { Stamp } from '@phosphor-icons/react/dist/icons/Stamp';
import { Barbell } from '@phosphor-icons/react/dist/icons/Barbell';
import { Camera } from '@phosphor-icons/react/dist/icons/Camera';
import { waterDropSvg } from '@kurda/shared';
import { ICON_WEIGHT, currency, drawn, named, type P } from './icon-kit';

export const FeatherIcon = /*#__PURE__*/ named(PenNib, 22);
export const TrophyIcon = /*#__PURE__*/ named(Trophy, 22);
/** Zêr earned or paid back, in the outline every list row uses. */
export const CoinsIcon = /*#__PURE__*/ named(Coins, 22);
/** Two people with a plus: starting a group. */
export const GroupAddIcon = /*#__PURE__*/ drawn('people-add', 22);
/** A drop of the water lessons bring, poured over the garden. */
export const WaterIcon = /*#__PURE__*/ currency(waterDropSvg, 22);
/** A player moved to the other team. */
export const SwapIcon = /*#__PURE__*/ named(ArrowsLeftRight, 18);
/** Choosing how something of yours looks, such as the bird that carries your letters. */
export const PaletteIcon = /*#__PURE__*/ named(Palette, 18);

/* The landing page's pictures of a lesson: a clip to play, a word to say. */
export const PlayIcon = /*#__PURE__*/ named(Play, 22, 'fill');
export const MicIcon = /*#__PURE__*/ named(Microphone, 22);
export const SpeakerIcon = /*#__PURE__*/ named(SpeakerHigh, 22);
/** Your friend code, the one a friend scans to find you. */
export const QrCodeIcon = /*#__PURE__*/ named(QrCode, 22);
/** Taking a picture with the device's camera for a post. */
export const CameraIcon = /*#__PURE__*/ named(Camera, 22);
export const UndoIcon = /*#__PURE__*/ named(ArrowUUpLeft, 18);
export const RedoIcon = /*#__PURE__*/ named(ArrowUUpRight, 18);
export const CropIcon = /*#__PURE__*/ named(Crop, 22);

/* A look applied to the whole picture, and the dials behind it. */
export const FilterIcon = /*#__PURE__*/ named(MagicWand, 22);
export const SlidersIcon = /*#__PURE__*/ named(SlidersHorizontal, 22);
export const DrawIcon = /*#__PURE__*/ named(Pencil, 22);
/** Something written that can be corrected, such as the address a code was sent to. */
export const EditIcon = /*#__PURE__*/ named(Pencil, 22);
/** A conversation that does not buzz the phone. */
export const BellSlashIcon = /*#__PURE__*/ named(BellSlash, 22);
export const TextIcon = /*#__PURE__*/ named(TextAa, 22);
/** The days of the week, among the words to learn. */
export const CalendarIcon = /*#__PURE__*/ named(CalendarBlank, 22);
export const MinusIcon = /*#__PURE__*/ named(Minus, 22);

/* ---- The shell: one glyph per destination ---- */
/** The community wall: a page of what everyone wrote. */
export const WallIcon = /*#__PURE__*/ named(Newspaper, 22);

/** Peyvok's delete key. */
export const BackspaceIcon = /*#__PURE__*/ named(Backspace, 22);

/* Stories and playing with friends: a story read aloud, its player's keys, a question's clock, the host of a game,
   inviting a friend. */
export const HeadphonesIcon = /*#__PURE__*/ named(Headphones, 22);
export const PauseIcon = /*#__PURE__*/ named(Pause, 22, 'fill');
/** Stops a lesson's conversation, which then restarts from the top; not a pause. */
export const StopIcon = /*#__PURE__*/ named(Stop, 22, 'fill');
export const PreviousIcon = /*#__PURE__*/ named(SkipBack, 20, 'fill');
export const NextIcon = /*#__PURE__*/ named(SkipForward, 20, 'fill');
export const HostIcon = /*#__PURE__*/ named(Crown, 16, 'fill');
/** Hevalo+, on its own button. */
export const MembersIcon = /*#__PURE__*/ named(Crown, 22, 'fill');
// Taking someone out of a group.
export const RemovePersonIcon = /*#__PURE__*/ named(UserMinus, 22);
/** Reacting to a message with an emoji. */
export const ReactIcon = /*#__PURE__*/ named(Smiley, 20);

/* Leagues and badges: a league row moving up or down shows an arrow as well as a word; a badge's medal. */
export const UpIcon = /*#__PURE__*/ named(ArrowUp, 14, 'bold');
export const DownIcon = /*#__PURE__*/ named(ArrowDown, 14, 'bold');
export const MedalIcon = /*#__PURE__*/ named(Medal, 22);

/* A notice about your account's safety: a report answered, a decision, an appeal. */
export const SafetyIcon = /*#__PURE__*/ named(ShieldCheck, 22);

/* A caring message with a helpline. */
export const CareIcon = /*#__PURE__*/ named(HandHeart, 22);

/** Settings → Calm garden. */
export const PlantIcon = /*#__PURE__*/ named(Plant, 22);
export const AccuracyIcon = /*#__PURE__*/ named(Target, 22, 'bold');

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
export const KeyIcon = /*#__PURE__*/ named(Key, 22);
export const ProfileIcon = /*#__PURE__*/ named(UserCircle, 22);
/** A username, written after this sign. */
export const AtIcon = /*#__PURE__*/ named(At, 22);
/** The account's standing: a tier's shield in outline at a row's size. */
export const StandingIcon = /*#__PURE__*/ named(ShieldCheck, 22);

/* A letter's paper (letters/LetterComposer): drawing on it with a fine pen, a broad brush, a felt marker, a
   pencil, a crayon or watercolour, rubbing lines out, sticking stickers on, and choosing its lines, colour and ink. */
export const PaintIcon = /*#__PURE__*/ named(PaintBrush, 18);
export const PenIcon = /*#__PURE__*/ named(Pen, 18);
export const BrushIcon = /*#__PURE__*/ named(PaintBrushBroad, 18);
export const MarkerIcon = /*#__PURE__*/ named(Highlighter, 18);
export const PencilIcon = /*#__PURE__*/ named(PencilSimple, 18);
export const CrayonIcon = /*#__PURE__*/ named(Scribble, 18);
export const WatercolourIcon = /*#__PURE__*/ named(Drop, 18);
export const EraserIcon = /*#__PURE__*/ named(Eraser, 18);
export const PaperIcon = /*#__PURE__*/ named(Swatches, 18);
export const StickerIcon = /*#__PURE__*/ named(Sticker, 18);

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
