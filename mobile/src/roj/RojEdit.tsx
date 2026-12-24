import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { dayWord, dayWordKurdish, wordPictureSvg, type DayWordId, type RojCard, type RojCorner, type RojGround, type RojPage, type RojText, type StickerKind } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import type { PickedPicture } from '../composer/picked';
import { haptic } from '../feedback/haptics';
import { localDay } from '../garden/visits';
import { useI18n } from '../i18n/I18nContext';
import { isRTL } from '../i18n/format';
import { useCourseDialect } from '../learn/courseDialect';
import { StickerTray } from '../letters/StickerBoard';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { Icon } from '../theme/Icon';
import { MediaGlassButton } from '../theme/MediaGlass';
import { PressableScale } from '../theme/MotionParts';
import { ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { clearOf, freeCorner, groundFor, onGround, raised, rewritten, roomFor, withSticker, withText, withWord, type NewText, type Thing } from './make';
import { RojBoard } from './RojBoard';
import { RojCardArt } from './RojCard';
import { GroundDots, RojGroundArt, inkFor } from './RojGround';
import { RojPageWrite } from './RojPageWrite';
import { RojShots, WithPhoto, type Side } from './RojShots';
import { RojWrite } from './RojWrite';
import type { Stage } from './stage';

/**
 * A day being dressed: the picture as friends will see it, with words and stickers laid on by the tools at its top, the
 * day's word first among the stickers. A photo has one tool more, which gives it a page of words as its other side; while that page is the large
 * side, a tap on it opens it again and the tools for the photo are away with the photo. Words alone stand on a painted
 * ground, chosen from the row at the foot; a card is painted already.
 */

const TOOL = 48;

/** How large the round tools are and how far apart: smaller where the picture is too narrow for `count` of them beside the way out. */
function toolsFor(width: number, count: number): { size: number; gap: number } {
  const [size, gap] = [TOOL, spacing.ms];
  const least = (count + 1) * size + (count + 2) * gap;
  if (width >= least) return { size, gap };
  return { size: Math.min(TOOL, Math.floor((width - (count + 2) * spacing.sm) / (count + 1))), gap: spacing.sm };
}

export function RojEdit({
  stage,
  picture,
  face,
  swapped,
  page,
  onPage,
  onSwap,
  corner,
  onCorner,
  onPicture,
  ground,
  onGroundChange,
  card,
  owner,
  things,
  onThings,
  writeFirst,
  onWriting,
  onSaid,
  onClose,
}: {
  stage: Stage;
  picture: PickedPicture | null;
  face: PickedPicture | null;
  /** The face is the large one of the two. */
  swapped: boolean;
  /** The photo's other side, which stands in for the smaller picture of a Rûbirû. */
  page: RojPage | null;
  onPage: (page: RojPage | null) => void;
  onSwap: () => void;
  /** Where the small side stands. */
  corner: RojCorner;
  onCorner: (corner: RojCorner) => void;
  /** The picture is on the screen, so the camera behind it can go. */
  onPicture: () => void;
  /** The painted ground of words alone; null under a picture. */
  ground: RojGround | null;
  onGroundChange: (ground: RojGround) => void;
  /** The painted card being dressed, in place of a picture, and the name a garden on it goes by. */
  card: RojCard | null;
  owner: string;
  things: readonly Thing[];
  onThings: (change: (things: readonly Thing[]) => Thing[]) => void;
  /** Words alone start with the keyboard up. */
  writeFirst: boolean;
  /** Words are being written: the whole screen is the keyboard's and theirs. */
  onWriting: (writing: boolean) => void;
  onSaid: (text: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const dir = useDirection();
  const blank: NewText = { text: '', font: 'clean', ink: ground ? inkFor(ground) : card ? 'black' : 'white', plate: false };
  const [writing, setWriting] = useState<{ key: number | null; start: NewText } | null>(() => (writeFirst ? { key: null, start: blank } : null));
  const [paging, setPaging] = useState<RojPage | null>(null);
  /** The second side was put there just now, and lands. Words that waited for their photo see it land the same way. */
  const [came, setCame] = useState(page?.first === true);
  const [picking, setPicking] = useState(false);
  const [holding, setHolding] = useState(false);
  const latest = useRef(things);
  latest.current = things;

  const word = dayWord(localDay());
  const hasWord = things.some((thing) => thing.kind === 'word');

  const photo = swapped && face ? face : picture;
  const sides: Side[] = page && photo ? [{ picture: photo.uri, anyShape: true }, { page }] : [picture, face].flatMap((shot) => (shot ? [{ picture: shot.uri }] : []));
  /** Where something small stands that the things keep clear of. */
  const small = sides.length > 1 ? corner : null;
  const pageLarge = page?.first === true;

  const write = (): void => (roomFor(things, 'text') ? setWriting({ key: null, start: blank }) : onSaid(t('roj.make.full')));
  const written = (text: NewText | null): void => {
    const at = writing;
    setWriting(null);
    if (!at) return;
    if (at.key === null) {
      if (text) onThings((all) => withText(all, text, small));
      return;
    }
    onThings((all) => (text ? all.map((thing) => (thing.key === at.key && thing.kind === 'text' ? { ...thing, at: rewritten(thing.at, text) } : thing)) : all.filter((thing) => thing.key !== at.key)));
  };
  const stick = (kind: StickerKind): void => {
    setPicking(false);
    onThings((all) => withSticker(all, kind, small));
  };
  const takeWord = (): void => {
    haptic('select');
    setPicking(false);
    onThings((all) => (hasWord ? all.filter((thing) => thing.kind !== 'word') : withWord(all, word, small)));
  };
  const paged = (next: RojPage | null): void => {
    setPaging(null);
    if ((next === null) !== (page === null)) setCame(true);
    if (next && !page) {
      haptic('tap');
      onThings((all) => clearOf(all, corner));
    }
    onPage(next);
  };
  // The small side and the day's word make way for each other, whichever was moved last.
  const change = (thing: Thing): void => {
    onThings((all) => all.map((other) => (other.key === thing.key ? thing : other)));
    const free = freeCorner([thing], corner);
    if (small && free !== corner) onCorner(free);
  };
  const stand = (to: RojCorner): void => {
    onCorner(to);
    onThings((all) => clearOf(all, to));
  };
  const choose = (next: RojGround): void => {
    if (page) return onPage({ ...page, ground: next });
    if (!ground) return;
    onThings((all) => onGround(all, inkFor(ground), inkFor(next)));
    onGroundChange(next);
  };

  const isWriting = writing !== null || paging !== null;
  const tell = useEffectEvent(onWriting);
  useEffect(() => tell(isWriting), [isWriting]);

  // Words opened again are set over the picture by the writer, so the board leaves them out meanwhile.
  const shown = writing?.key ? things.filter((thing) => thing.key !== writing.key) : things;
  const tools = !holding && !isWriting;
  const { size, gap } = toolsFor(stage.width, photo ? 4 : 3);
  const dots = pageLarge ? page.ground : ground;
  return (
    <>
      <View style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]} testID="roj-edit">
        {card ? (
          <RojCardArt card={card} width={stage.width} owner={owner} />
        ) : ground ? (
          <RojGroundArt ground={ground} width={stage.width} />
        ) : (
          <RojShots
            sides={sides}
            scale={stage.scale}
            corner={corner}
            swapped={page ? pageLarge : swapped}
            onSwap={onSwap}
            swapLabel={t(page ? 'roj.swapPage' : 'roj.swap')}
            onCorner={stand}
            onPage={() => setPaging(page)}
            pageLabel={page ? `${t('roj.make.words')}: ${page.text}` : undefined}
            arrives={came}
            onLoad={onPicture}
            onError={onPicture}
          />
        )}
        <WithPhoto away={pageLarge}>
          <RojBoard
            things={shown}
            stage={stage}
            onChange={change}
            onTouch={(key) => (latest.current[latest.current.length - 1]?.key === key ? undefined : onThings((all) => raised(all, key)))}
            onRemove={(key) => onThings((all) => all.filter((thing) => thing.key !== key))}
            onEdit={(key, { text, font, ink, plate }: RojText) => setWriting({ key, start: { text, font, ink, plate } })}
            onHolding={setHolding}
          />
        </WithPhoto>
        {tools ? (
          <View style={[styles.bar, { flexDirection: dir.row, left: gap, right: gap }]} pointerEvents="box-none">
            <MediaGlassButton icon="close" label={t('common.close')} onPress={onClose} size={size} testID="roj-edit-close" />
            <ReachGroup gap={gap}>
              <View style={{ flexDirection: dir.row, gap }}>
                {pageLarge ? null : (
                  <>
                    <MediaGlassButton icon="text-t" label={t('roj.make.write')} onPress={write} size={size} testID="roj-tool-text" />
                    <MediaGlassButton icon="sticker" label={t('letters.paper.stickers')} onPress={() => (roomFor(things, 'sticker') || !hasWord ? setPicking(true) : onSaid(t('roj.make.full')))} size={size} testID="roj-tool-sticker" />
                  </>
                )}
                {photo ? (
                  <MediaGlassButton
                    icon="photo-page"
                    label={t('roj.make.page')}
                    onPress={() => setPaging(page ?? { text: '', ground: groundFor(new Date().getHours()), font: 'clean' })}
                    size={size}
                    iconSize={26}
                    testID="roj-tool-page"
                  />
                ) : null}
              </View>
            </ReachGroup>
          </View>
        ) : null}
        {tools && dots ? (
          <View style={styles.grounds}>
            <GroundDots ground={dots} room={stage.width - 2 * spacing.ms} onChange={choose} />
          </View>
        ) : null}
      </View>
      {writing ? <RojWrite key={writing.key ?? 'new'} start={writing.start} arabic={isRTL(locale)} onDone={written} /> : null}
      {paging ? <RojPageWrite start={paging} scale={stage.scale} arabic={isRTL(locale)} onDone={paged} /> : null}
      <BottomSheet visible={picking} onClose={() => setPicking(false)} title={t('letters.paper.stickers')} icon="sticker" testID="roj-stickers">
        <SheetScrollView>
          <DayWordRow word={word} on={hasWord} onPress={takeWord} />
          <StickerTray onPick={stick} full={!roomFor(things, 'sticker')} fullSaid={t('roj.make.full')} brief testID="roj-sticker-tray" />
        </SheetScrollView>
      </BottomSheet>
    </>
  );
}

/** The day's word first among the stickers: its painted card with its name, on the picture at a tap and off at the next. */
function DayWordRow({ word, on, onPress }: { word: DayWordId; on: boolean; onPress: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const name = dayWordKurdish(word, useCourseDialect());
  const xml = useMemo(() => wordPictureSvg({ id: word }), [word]);
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${t('dictionary.wordOfDay')}: ${name}`}
      testID="roj-tool-word"
      style={[styles.word, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}
    >
      <View style={styles.card} {...decorative()}>
        <SvgXml xml={xml} width={WORD_ART} height={WORD_ART} />
      </View>
      <View style={styles.names}>
        <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[styles.what, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
          {t('dictionary.wordOfDay')}
        </Text>
      </View>
      <Icon name={on ? 'check' : 'plus'} size={24} color={on ? colors.accentText : colors.textPrimary} />
    </PressableScale>
  );
}

const WORD_CARD = 60;
const WORD_ART = 48;

const styles = StyleSheet.create({
  stage: { position: 'absolute', overflow: 'hidden', borderRadius: radii.xl },
  bar: { position: 'absolute', top: spacing.ms, justifyContent: 'space-between' },
  word: { alignItems: 'center', gap: spacing.ms, padding: spacing.sm, paddingHorizontal: spacing.ms, borderRadius: radii.lg, marginBottom: spacing.md },
  // White in both schemes, as the card is on the picture.
  card: { width: WORD_CARD, height: WORD_CARD, borderRadius: radii.md, backgroundColor: '#FDFEFE', alignItems: 'center', justifyContent: 'center' },
  names: { flex: 1, minWidth: 0 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  what: { fontSize: typography.sizes.text },
  grounds: { position: 'absolute', left: spacing.ms, right: spacing.ms, bottom: spacing.ms },
});
