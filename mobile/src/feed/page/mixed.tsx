import { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { evenText, linesOf, pageHolds, type LetterPaper, type Mention, type PostPollView } from '@kurda/shared';
import type { SlideImage } from '../../composer/PostPictures';
import { useI18n } from '../../i18n/I18nContext';
import { formatCompact } from '../../i18n/format';
import { useDirection } from '../../reports/direction';
import { MentionText, OVER_PICTURE } from '../../social/MentionText';
import { fontScaleCap, spacing, typography } from '../../theme/tokens';
import { PollBlock, pollFoot } from '../PollBlock';
import { PAGE_INK, PictureBed, WordsOnPaper, inkOver, settleWords } from '../PaperPage';
import { usePoll } from '../postAnswers';
import { sheetLook, useArrived } from '../sheetLook';
import type { FeedItem } from '../types';
import type { ClearRoom } from './ClearView';
import { AskedOnPaper, settleAsk, settlePoll, useAsked, type PollRoom } from './asked';
import { DrawnLeaf, isDrawn, leavesOf, type Leaf, type LeafSetting } from './leaves';
import { PagePicture } from './PagePictures';
import { PageSlides } from './PageSlides';

/**
 * A post whose pages are of several kinds, on its page of Home: a sheet for each that is written, a picture filling its
 * page with its words over the foot, and the poll under its question. They are turned like the pages of any other.
 */

export interface MixedLeaf extends Leaf {
  picture: SlideImage | null;
  poll: PostPollView | null;
}

/** A post's pages with what each holds, or null for a post whose pages are all of one kind. */
export function mixedLeavesOf(item: Parameters<typeof leavesOf>[0], pictures: readonly SlideImage[]): MixedLeaf[] | null {
  const holds = pageHolds(item.decor, item.pages);
  if (!holds) return null;
  const leaves = leavesOf(item);
  return holds.map(({ picture, poll }, i) => ({
    ...(leaves[i] ?? { text: null, goesOn: false, title: null, drawn: null }),
    picture: picture === undefined ? null : (pictures[picture] ?? null),
    poll: poll ? (item.poll ?? null) : null,
  }));
}

/** The most lines of a picture's words that stand over it. */
const CAPTION_LINES = 3;
const captionOf = ({ title, text }: Leaf): string => [title, text].filter(Boolean).join('\n');

export interface MixedSetting extends LeafSetting {
  /** How much larger than drawn the reader's phone sets its letters, and the room a button to read on takes. */
  letters: number;
  more: number;
}

interface SettledMixed {
  textMost: number[];
  poll: PollRoom | null;
  /** One of the pages has more than it shows. */
  cut: boolean;
}

/** How the words of each page are set, and the poll under its own. */
export function useSettledMixed(leaves: readonly MixedLeaf[], setting: MixedSetting): SettledMixed {
  const { t, locale } = useI18n();
  return useMemo(() => {
    const { letters, more, ...page } = setting;
    const wide = page.width - page.room.left - page.room.right;
    let poll: PollRoom | null = null;
    let cut = leaves.some((leaf) => leaf.goesOn);
    const written: { text: string | null; fit: ReturnType<typeof settleWords>['fit'] }[] = [];
    for (const leaf of leaves) {
      const { title, picture, drawn } = leaf;
      if (leaf.poll) poll = settlePoll({ poll: leaf.poll, foot: pollFoot(leaf.poll, t, locale, (n) => formatCompact(n, locale)), letters, more, page: { ...page, title, text: leaf.text } });
      if (picture && linesOf(captionOf(leaf), typography.sizes.text * letters, wide) > CAPTION_LINES) cut = true;
      // Only sheets with nothing but words on them are set in one size.
      const text = picture || drawn || leaf.poll ? null : leaf.text;
      const { fit } = settleWords({ ...page, title: text ? title : null, text });
      if (text && fit.cut) cut = true;
      written.push({ text, fit });
    }
    return { textMost: evenText(written), poll, cut: cut || Boolean(poll?.shortened) };
  }, [leaves, setting, t, locale]);
}

export function MixedLeaves({
  item,
  leaves,
  settled,
  setting,
  mentions,
  rail,
  bare = false,
  dots,
  at,
  front,
  under,
  onCut,
  land,
  onShown,
}: {
  item: Pick<FeedItem, 'id' | 'poll'>;
  leaves: readonly MixedLeaf[];
  settled: SettledMixed;
  setting: MixedSetting;
  mentions?: readonly Mention[];
  /** The width the page's buttons take. */
  rail: number;
  /** Nothing stands over the post: no shade for buttons, and no words over a picture. */
  bare?: boolean;
  dots: number | null;
  /** The page shown, whose ink the dots take. */
  at: number;
  front: boolean;
  /** The album paper a picture lies on. */
  under: LetterPaper;
  onCut: (cut: boolean) => void;
  land?: { at: number } | null;
  onShown: (index: number) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { rtl } = useDirection();
  const { paper, width, height, head, bed, room, most, least } = setting;
  const { arrived, onArrived } = useArrived();
  const look = useMemo(() => sheetLook(paper), [paper]);
  const ready = useCallback((i: number) => !leaves[i]?.picture || arrived(i), [leaves, arrived]);
  // A vote changes the page it is given on.
  const poll = usePoll(item.id, item.poll);
  const changed = useMemo(() => ({ mentions, poll }), [mentions, poll]);
  const page = { paper, width, height, head, bed, rail, mirrored: rtl };
  const titled = Boolean(leaves[0]?.title);
  const pictures = leaves.filter((leaf) => leaf.picture).length;
  const slide = (leaf: MixedLeaf, i: number): React.JSX.Element => {
    const { title, text, picture } = leaf;
    if (picture) {
      const n = leaves.slice(0, i + 1).filter((one) => one.picture).length;
      return (
        <View style={{ width, height }}>
          <PictureBed paper={under} />
          <PagePicture image={picture} index={n - 1} width={width} height={height} room={bare ? BARE : { top: head, bottom: bed }} rail={!bare} place={t('composer.picture.label', { n, total: pictures })} onLoad={() => onArrived(i)} />
          {bare ? null : <Caption text={captionOf(leaf)} mentions={mentions} setting={setting} />}
        </View>
      );
    }
    if (leaf.poll && settled.poll) return <PollLeaf postId={item.id} leaf={leaf} poll={leaf.poll} room={settled.poll} setting={setting} rail={rail} mirrored={rtl} mentions={mentions} onCut={onCut} />;
    if (isDrawn(leaf))
      return (
        <View style={{ width, height }}>
          <DrawnLeaf paper={paper} leaf={leaf} width={width} height={height} room={room} mentions={mentions} onCut={onCut} />
        </View>
      );
    return <WordsOnPaper {...page} room={room} most={most} least={least} title={title} text={text} textMost={settled.textMost[i]} underTitle={titled} />;
  };
  return (
    <PageSlides
      items={leaves}
      keyOf={(_, i) => String(i)}
      slide={slide}
      width={width}
      height={height}
      dots={dots}
      ink={leaves[at]?.picture ? PAGE_INK.light : inkOver(paper)}
      look={look}
      front={front}
      ready={ready}
      changed={changed}
      land={land}
      onShown={onShown}
      testID="page-leaves"
    />
  );
}

/** Without anything over it a picture has the whole screen. */
const BARE = { top: 0, bottom: 0 };

/** A picture's words over its foot, with the shade they, the header and the writer's name are read on. */
function Caption({ text, mentions, setting: { height, head, bed, room } }: { text: string; mentions?: readonly Mention[]; setting: MixedSetting }): React.JSX.Element {
  const dir = useDirection();
  return (
    <>
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0)']} style={[styles.shade, { top: 0, height: head + spacing.xl }]} />
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.62)']} style={[styles.shade, { bottom: 0, height: Math.min(height * 0.5, bed + 200) }]} />
      {text ? (
        <View style={[styles.caption, { left: room.left, right: room.right, bottom: bed + spacing.sm }]} pointerEvents="none" testID="page-caption">
          <MentionText text={text} mentions={mentions} look={OVER_PICTURE} maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={CAPTION_LINES} style={[styles.said, dir.own]} />
        </View>
      ) : null}
    </>
  );
}

/** The page alone, without what only a poll on it is measured by. */
const pageAlone = ({ letters: _letters, more: _more, ...page }: MixedSetting): LeafSetting => page;

function PollLeaf({
  postId,
  leaf,
  poll,
  room: { under, size },
  setting,
  rail,
  mirrored,
  mentions,
  onCut,
}: {
  postId: string;
  leaf: MixedLeaf;
  poll: PostPollView;
  room: PollRoom;
  setting: MixedSetting;
  rail: number;
  mirrored: boolean;
  mentions?: readonly Mention[];
  onCut: (cut: boolean) => void;
}): React.JSX.Element {
  const { title, text } = leaf;
  const { paper, width, height, room } = setting;
  const asking = useMemo(() => ({ ...pageAlone(setting), title, text, under }), [setting, title, text, under]);
  const settled = useMemo(() => settleAsk(asking), [asking]);
  const { answers, ...asked } = useAsked(settled, under, Boolean(title));
  const place = { left: room.left, right: room.right };
  return (
    <View style={{ width, height }}>
      {isDrawn(leaf) ? (
        <DrawnLeaf paper={paper} leaf={leaf} width={width} height={height} room={{ ...room, bottom: room.bottom + under + spacing.md }} mentions={mentions} onCut={onCut} />
      ) : (
        <AskedOnPaper page={asking} settled={settled} {...asked} rail={rail} mirrored={mirrored} />
      )}
      <View style={[styles.poll, place, leaf.drawn ? { bottom: room.bottom } : { top: answers }]} pointerEvents="box-none">
        <PollBlock postId={postId} poll={poll} ink={inkOver(paper)} size={size} />
      </View>
    </View>
  );
}

/** The same pages with nothing over them, on the whole screen (ClearView.tsx). */
export function ClearMixed({
  item,
  leaves,
  paper,
  screen,
  most,
  least,
  letters,
  under,
  at,
  land,
  onShown,
}: Pick<MixedSetting, 'paper' | 'most' | 'least' | 'letters'> & {
  item: Pick<FeedItem, 'id' | 'poll'>;
  leaves: readonly MixedLeaf[];
  screen: ClearRoom;
  under: LetterPaper;
  at: number;
  land: { at: number } | null;
  onShown: (index: number) => void;
}): React.JSX.Element {
  const { width, height, top, bottom } = screen;
  const setting = useMemo(
    () => ({ paper, width, height, head: 0, bed: bottom, most, least, letters, more: 0, room: { top: top + spacing.xl, bottom: bottom + spacing.xl, left: spacing.lg, right: spacing.lg } }),
    [paper, width, height, top, bottom, most, least, letters],
  );
  const settled = useSettledMixed(leaves, setting);
  return <MixedLeaves item={item} leaves={leaves} settled={settled} setting={setting} rail={0} bare dots={null} at={at} front under={under} onCut={uncut} land={land} onShown={onShown} />;
}

/** Words that go on past the page are read on the post's own. */
const uncut = (): void => undefined;

const styles = StyleSheet.create({
  shade: { position: 'absolute', left: 0, right: 0 },
  caption: { position: 'absolute' },
  said: { color: PAGE_INK.light, fontSize: typography.sizes.text, lineHeight: 23, fontWeight: typography.weights.medium },
  poll: { position: 'absolute' },
});
