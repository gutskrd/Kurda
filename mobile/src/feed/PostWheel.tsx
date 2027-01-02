import { useState, type ReactNode } from 'react';
import type { LegacyPanGesture as PanGesture } from 'react-native-gesture-handler';
import { ROJ_MARKS, ROJ_NOW } from '@kurda/shared';
import { describeError } from '../api/errors';
import { useKept } from '../api/kept';
import { useAuth } from '../auth/AuthContext';
import type { PostMenu } from '../composer/PostExtras';
import { haptic } from '../feedback/haptics';
import { GroupAvatar } from '../groups/GroupAvatar';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useParentalOff } from '../parental/supervision';
import { Avatar } from '../profile/Avatar';
import { FaceRound } from '../roj/FaceRound';
import { shownName } from '../social/format';
import type { IconName } from '../theme/Icon';
import { showNotice } from '../theme/notice';
import { showSnack } from '../theme/snack';
import { useSteady } from '../theme/useSteady';
import { Wheel, type WheelItem } from '../theme/Wheel';
import { useWheelHold } from '../theme/wheelFinger';
import type { Spot } from '../theme/wheelShape';
import { passOn, type PostWay } from './PostSheet';
import type { FeedItem } from './types';
import type { PostDeed } from './usePostDeeds';
import { shutFaces, type Mine, type PostEngagementState } from './usePostEngagement';
import { readPeople, sendWords, type SendTo } from './useSendPost';

/**
 * The round menu of a post held down: what its buttons and its "⋯" offer, each always in the same place. React opens a
 * ring with the reader's own six faces, Share one with the people written with lately, and Not for me one with what a wall
 * leaves out. It adds no action of its own, so whoever cannot hold a finger still misses nothing; what is seldom wanted
 * (blocking, taking one's name out, copying the link) stays behind More, which is the "⋯".
 */

export interface HeldPost {
  item: FeedItem;
  menu: PostMenu;
  engage: PostEngagementState;
  deeds: readonly PostDeed[];
  /** A reaction chosen, and where its petal was, for the host to bring it to the post and give it. */
  onReact: (given: Mine, from: Spot) => void;
}

/** A finger held down, and the menu it opens, for the host to draw. A button opens the same one with `openAt`. */
export function usePostWheel(post: HeldPost): { hold: PanGesture; wheel: ReactNode; openAt: (at: Spot) => void } {
  const [at, setAt] = useState<Spot | null>(null);
  const openAt = useSteady((spot: Spot) => {
    shutFaces();
    setAt(spot);
  });
  const held = useSteady((spot: Spot) => {
    haptic('hold');
    openAt(spot);
  });
  const hold = useWheelHold(held);
  return { hold, openAt, wheel: at ? <PostWheel {...post} at={at} onClose={() => setAt(null)} /> : null };
}

/** A chosen face is seen to give under the finger before it sets off for the post. */
const GIVES_MS = 130;
/** As many of the people written with lately as leave room for the way to everybody else. */
const CLOSEST = 7;
/** Read again after this long, since who is written with changes. */
const FRESH_MS = 5 * 60 * 1000;

/** What a way of the "⋯" is called in a petal, and its picture there where the sheet's stands for something else on a wheel. */
const SHORT: Readonly<Record<string, { label: TranslationKey; icon?: IconName }>> = {
  edit: { label: 'profile.edit.short' },
  delete: { label: 'common.delete' },
  not: { label: 'feed.notInterested' },
  less: { label: 'post.wheel.less' },
  mute: { label: 'post.wheel.mute' },
  report: { label: 'moderation.report' },
};
const OWN = ['edit', 'delete'];
/** Four stand in the corners. The finger comes from the petal that opened them, beside the last two, with Report on the far side. */
const TURNED_DOWN = ['mute', 'report', 'less', 'not'];

export function PostWheel({ item, menu, engage, deeds, onReact, at, onClose }: HeldPost & { at: Spot; onClose: () => void }): React.JSX.Element {
  const { isGuest } = useAuth();
  const { t } = useI18n();
  const chatsOff = useParentalOff('chat');
  const { mine, twice, answering } = engage;
  const { faces } = answering;
  const words = item.review === 'held' ? null : (passOn(item)?.words ?? null);
  const closest = useClosest();

  const deed = (key: PostDeed['key'], label: TranslationKey, more?: Partial<WheelItem>): WheelItem | undefined => {
    const found = deeds.find((d) => d.key === key);
    return found && { key, label: t(label), says: found.label, icon: found.icon, onPress: found.onPress, ...more };
  };
  const petal = (way: PostWay): WheelItem => {
    const short = SHORT[way.key];
    const danger = way.danger || way.key === 'report';
    return { key: way.key, label: short ? t(short.label) : way.label, says: way.label, icon: short?.icon ?? way.icon, danger, onPress: way.onPress };
  };
  const ways = (keys: readonly string[]): WheelItem[] => keys.flatMap((key) => menu.ways.filter((way) => way.key === key).map(petal));

  // What two taps give, for a finger that goes straight up and on, however long it stops at the faces on its way.
  const atOnce: WheelItem['past'] = mine
    ? undefined
    : { picture: (size) => <FaceRound mark={twice.mark} face={twice.face} size={size} ground="none" />, onPress: (from) => onReact(twice, from) };
  const marks = ROJ_MARKS.map((mark, i): WheelItem => {
    const chosen = mine?.mark === mark;
    const takes = faces.way(mark) === 'take';
    const face = chosen ? mine.face : faces.face(mark);
    return {
      key: `face-${i}`,
      says: mark === ROJ_NOW ? t('roj.face.now') : t('chat.reactions.with', { emoji: mark }),
      picture: (size, ink) => <FaceRound mark={mark} face={face} size={size} ring={chosen} empty={takes && mark !== ROJ_NOW} ground="none" ink={ink} />,
      checked: chosen,
      past: i === 0 && atOnce ? { onPress: atOnce.onPress } : undefined,
      // The one there is comes off again, and one without a face opens the camera, as in the row of faces.
      onPress: (from) => (chosen || takes ? answering.pick(null, mark) : void setTimeout(() => onReact({ mark, face }, from), GIVES_MS)),
    };
  });

  const everybody = deed('share', 'stories.library.more', { key: 'everybody', icon: 'more' });
  const sends = words !== null && !isGuest && !chatsOff && closest.people?.length !== 0;
  const people = [...(closest.people?.slice(0, CLOSEST).map((to) => person(to, () => closest.send(to, words ?? ''))) ?? (closest.failed ? [] : waiting(t('common.loading')))), ...(everybody ? [everybody] : [])];

  const turnedDown = ways(TURNED_DOWN);
  // The hand that holds comes from below and lies over the foot of the wheel: what is done most stands round its top.
  const items = [
    deed('react', 'chat.reactions.pick', isGuest ? undefined : { says: t('chat.reactions.pick'), icon: 'smiley', ring: marks, past: atOnce }),
    deed('comment', 'post.wheel.comment'),
    deed('share', 'profile.share.short', sends ? { says: t('share.withFriends'), ring: people, onNear: closest.read } : undefined),
    // How often it was passed on is told beside its button; here only what the petal does.
    deed('repost', 'repost.do', { says: t(deeds.some((d) => d.icon === 'repost-done') ? 'repost.undo' : 'repost.do') }),
    deed('gift', 'chat.preview.gift'),
    ...ways(OWN),
    menu.open && { key: 'more', label: t('stories.library.more'), says: t('post.menu'), icon: 'more' as const, onPress: menu.open },
    ...(turnedDown.length > 1 ? [{ key: 'turned-down', label: t('post.wheel.notForMe'), says: t('post.wheel.notForMe'), icon: 'eye-off' as const, ring: turnedDown }] : turnedDown),
    deed('save', deeds.some((d) => d.icon === 'bookmark-fill') ? 'feed.savedSnack' : 'feed.save'),
  ].filter((one) => one !== undefined);

  return <Wheel at={at} items={items} label={t('post.menu')} onClose={onClose} />;
}

/** Somebody to send the post to, by their picture and what they are called for short. */
function person(to: SendTo, onPress: () => void): WheelItem {
  const name = shownName(to);
  return {
    key: `to-${to.userId}`,
    label: to.group ? name : name.split(/\s+/)[0],
    says: name,
    picture: (size) => (to.group ? <GroupAvatar name={name} size={size} photoUrl={to.photoUrl} /> : <Avatar name={to.username} size={size} photoUrl={to.photoUrl} />),
    onPress,
  };
}

const waiting = (says: string): WheelItem[] => Array.from({ length: CLOSEST }, (_, i) => ({ key: `waiting-${i}`, label: ' ', says, picture: () => null, waiting: true }));

/**
 * The people written with lately, read when the finger first comes near Share and kept for the next post, and sending to
 * one of them. The wheel is gone by the time it is sent, so that is said at the foot of the screen.
 */
function useClosest(): { people: SendTo[] | null; failed: boolean; read: () => void; send: (to: SendTo, words: string) => void } {
  const { client } = useAuth();
  const { t } = useI18n();
  const [known, setKnown] = useKept<{ at: number; people: SendTo[] } | null>('post.closest', null);
  const [reading, setReading] = useState<'no' | 'now' | 'failed'>('no');
  return {
    people: known?.people ?? null,
    failed: reading === 'failed',
    read: () => {
      if (reading === 'now' || (known && Date.now() - known.at < FRESH_MS)) return;
      setReading('now');
      void readPeople(client).then((read) => {
        setReading(read.ok ? 'no' : 'failed');
        if (read.ok) setKnown({ at: Date.now(), people: read.data });
      });
    },
    send: (to, words) =>
      void sendWords(client, to, words).then((sent) => {
        haptic(sent.ok ? 'tap' : 'error');
        if (sent.ok) showSnack({ icon: 'check', text: t('share.sentTo', { name: shownName(to) }) });
        else showNotice(describeError(sent.error, t));
      }),
  };
}
