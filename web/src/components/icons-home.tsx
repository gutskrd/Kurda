/** The icons Home's wall and day sheet draw, re-exported by icons.tsx so the front page's download leaves them out. */
import { EyeSlash } from '@phosphor-icons/react/dist/icons/EyeSlash';
import { SpeakerSimpleSlash } from '@phosphor-icons/react/dist/icons/SpeakerSimpleSlash';
import { DotsThree } from '@phosphor-icons/react/dist/icons/DotsThree';
import { Prohibit } from '@phosphor-icons/react/dist/icons/Prohibit';
import { Flag } from '@phosphor-icons/react/dist/icons/Flag';
import { SignOut } from '@phosphor-icons/react/dist/icons/SignOut';
import { LinkSimple } from '@phosphor-icons/react/dist/icons/LinkSimple';
import { Plus } from '@phosphor-icons/react/dist/icons/Plus';
import { Trash } from '@phosphor-icons/react/dist/icons/Trash';
import { Copy } from '@phosphor-icons/react/dist/icons/Copy';
import { ShieldCheck } from '@phosphor-icons/react/dist/icons/ShieldCheck';
import { Sparkle } from '@phosphor-icons/react/dist/icons/Sparkle';
import { Lightning } from '@phosphor-icons/react/dist/icons/Lightning';
import { Snowflake } from '@phosphor-icons/react/dist/icons/Snowflake';
import { Tag } from '@phosphor-icons/react/dist/icons/Tag';
import { FrameCorners } from '@phosphor-icons/react/dist/icons/FrameCorners';
import { ArrowsDownUp } from '@phosphor-icons/react/dist/icons/ArrowsDownUp';
import { Funnel } from '@phosphor-icons/react/dist/icons/Funnel';
import { ChartBarHorizontal } from '@phosphor-icons/react/dist/icons/ChartBarHorizontal';
import { Quotes } from '@phosphor-icons/react/dist/icons/Quotes';
import { GlobeSimple } from '@phosphor-icons/react/dist/icons/GlobeSimple';
import { drawn, named } from './icon-kit';

export const CommentIcon = /*#__PURE__*/ drawn('chat', 22);
/** A streak freeze, which keeps a missed day, as on the phone. */
export const IceIcon = /*#__PURE__*/ named(Snowflake, 22);

/** A box under a lid with a bow: a gift, in the wall's soft line. */
export const GiftIcon = /*#__PURE__*/ drawn('gift', 22);
/** The address of a thing, for copying. */
export const LinkIcon = /*#__PURE__*/ named(LinkSimple, 22);
/** Posting it again on your own wall. */
export const RepostIcon = /*#__PURE__*/ drawn('repost', 22);
/** Reposted: the arrows with a tick inside. */
export const RepostedIcon = /*#__PURE__*/ drawn('repost-done', 22);
/** A poll under a post's words: a few bars of different lengths. */
export const PollIcon = /*#__PURE__*/ named(ChartBarHorizontal, 22);
/** Quoting a post in one of your own. */
export const QuoteIcon = /*#__PURE__*/ named(Quotes, 22);
/** Open to everyone, such as a post anyone may reply to. */
export const GlobeIcon = /*#__PURE__*/ named(GlobeSimple, 22);

/** Throwing something away, always behind a confirm. */
export const TrashIcon = /*#__PURE__*/ named(Trash, 22);
export const PlusIcon = /*#__PURE__*/ named(Plus, 22);

export const SignOutIcon = /*#__PURE__*/ named(SignOut, 22);

/* The quiet menu on a post or a profile: block, report. */
export const MoreIcon = /*#__PURE__*/ named(DotsThree, 22);
export const BlockIcon = /*#__PURE__*/ named(Prohibit, 22);
export const FlagIcon = /*#__PURE__*/ named(Flag, 22);
/** Fewer posts like this one on the wall. */
export const NotInterestedIcon = /*#__PURE__*/ named(EyeSlash, 22);
/** Someone whose posts stay off your wall, without them being told. */
export const MuteIcon = /*#__PURE__*/ named(SpeakerSimpleSlash, 22);

/** Copying a code or a link. */
export const CopyIcon = /*#__PURE__*/ named(Copy, 20);

/** A small solid shield with a tick, as on a league's safe week. */
export const ShieldIcon = /*#__PURE__*/ named(ShieldCheck, 14, 'fill');

export const SparkleIcon = /*#__PURE__*/ named(Sparkle, 16, 'fill');
export const XpIcon = /*#__PURE__*/ named(Lightning, 22, 'fill');

/* Shop items by kind (shop/ItemBrowser), standing in for one without a picture. */
export const TagIcon = /*#__PURE__*/ named(Tag, 22);
export const FrameIcon = /*#__PURE__*/ named(FrameCorners, 22);
/** The sort select's glyph in place of its word on a phone. */
export const SortIcon = /*#__PURE__*/ named(ArrowsDownUp, 18);
/** A sort and filter panel's funnel: outlined while nothing is narrowed, filled while something is. */
export const FunnelIcon = /*#__PURE__*/ named(Funnel, 20);
