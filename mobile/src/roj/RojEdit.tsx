import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ROJ_GROUNDS, ROJ_H, ROJ_W, dayWord, dayWordKurdish, wordPictureSvg, type RojCard, type RojCorner, type RojGround, type RojText, type StickerKind } from '@kurda/shared';
import type { PickedPicture } from '../composer/picked';
import { haptic } from '../feedback/haptics';
import { localDay } from '../garden/visits';
import { useI18n } from '../i18n/I18nContext';
import { isRTL } from '../i18n/format';
import { useCourseDialect } from '../learn/courseDialect';
import { StickerTray } from '../letters/StickerBoard';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { pressedDim } from '../theme/motion';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { radii, spacing } from '../theme/tokens';
import { clearOf, freeCorner, onGround, raised, rewritten, roomFor, withSticker, withText, withWord, type NewText, type Thing } from './make';
import { RojBoard } from './RojBoard';
import { RojCardArt } from './RojCard';
import { RojGroundArt, inkFor } from './RojPicture';
import { RojShots } from './RojShots';
import { RojWrite } from './RojWrite';
import type { Stage } from './stage';

/**
 * A day being dressed: the picture as friends will see it, with words, stickers and the day's word laid on by the three
 * tools at its top. Words alone stand on a painted ground, chosen from the row at the foot; a card is painted already.
 */

const TOOL = 48;
const GROUND = 48;

export function RojEdit({
  stage,
  picture,
  face,
  swapped,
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
  swapped: boolean;
  onSwap: () => void;
  /** Where a Rûbirû's small picture stands. */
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
  const dialect = useCourseDialect();
  const blank: NewText = { text: '', font: 'clean', ink: ground ? inkFor(ground) : card ? 'black' : 'white', plate: false };
  const [writing, setWriting] = useState<{ key: number | null; start: NewText } | null>(() => (writeFirst ? { key: null, start: blank } : null));
  const [picking, setPicking] = useState(false);
  const [holding, setHolding] = useState(false);
  const latest = useRef(things);
  latest.current = things;

  const word = dayWord(localDay());
  const wordXml = useMemo(() => wordPictureSvg({ id: word }), [word]);
  const hasWord = things.some((thing) => thing.kind === 'word');

  const write = (): void => (roomFor(things, 'text') ? setWriting({ key: null, start: blank }) : onSaid(t('roj.make.full')));
  const written = (text: NewText | null): void => {
    const at = writing;
    setWriting(null);
    if (!at) return;
    if (at.key === null) {
      if (text) onThings((all) => withText(all, text, face ? corner : null));
      return;
    }
    onThings((all) => (text ? all.map((thing) => (thing.key === at.key && thing.kind === 'text' ? { ...thing, at: rewritten(thing.at, text) } : thing)) : all.filter((thing) => thing.key !== at.key)));
  };
  const stick = (kind: StickerKind): void => {
    setPicking(false);
    onThings((all) => withSticker(all, kind, face ? corner : null));
  };
  const takeWord = (): void => {
    haptic('select');
    onThings((all) => (hasWord ? all.filter((thing) => thing.kind !== 'word') : withWord(all, word, face ? corner : null)));
  };
  // The small picture and the day's word make way for each other, whichever was moved last.
  const change = (thing: Thing): void => {
    onThings((all) => all.map((other) => (other.key === thing.key ? thing : other)));
    const free = freeCorner([thing], corner);
    if (face && free !== corner) onCorner(free);
  };
  const stand = (to: RojCorner): void => {
    onCorner(to);
    onThings((all) => clearOf(all, to));
  };
  const choose = (next: RojGround): void => {
    if (next === ground || !ground) return;
    haptic('select');
    onThings((all) => onGround(all, inkFor(ground), inkFor(next)));
    onGroundChange(next);
  };

  const isWriting = writing !== null;
  const tell = useEffectEvent(onWriting);
  useEffect(() => tell(isWriting), [isWriting]);

  // Words opened again are set over the picture by the writer, so the board leaves them out meanwhile.
  const shown = writing?.key ? things.filter((thing) => thing.key !== writing.key) : things;
  const tools = !holding && !isWriting;
  return (
    <>
      <View style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]} testID="roj-edit">
        {card ? (
          <RojCardArt card={card} width={stage.width} owner={owner} />
        ) : ground ? (
          <RojGroundArt ground={ground} width={stage.width} />
        ) : (
          <RojShots picture={picture?.uri ?? null} face={face?.uri} scale={stage.scale} corner={corner} swapped={swapped} onSwap={onSwap} onCorner={stand} swapLabel={t('roj.swap')} onLoad={onPicture} onError={onPicture} />
        )}
        <RojBoard
          things={shown}
          stage={stage}
          onChange={change}
          onTouch={(key) => (latest.current[latest.current.length - 1]?.key === key ? undefined : onThings((all) => raised(all, key)))}
          onRemove={(key) => onThings((all) => all.filter((thing) => thing.key !== key))}
          onEdit={(key, { text, font, ink, plate }: RojText) => setWriting({ key, start: { text, font, ink, plate } })}
          onHolding={setHolding}
        />
        {tools ? (
          <View style={[styles.bar, { flexDirection: dir.row }]} pointerEvents="box-none">
            <MediaGlassButton icon="close" label={t('common.close')} onPress={onClose} size={TOOL} testID="roj-edit-close" />
            <ReachGroup gap={spacing.ms}>
              <View style={[styles.tools, { flexDirection: dir.row }]}>
                <MediaGlassButton icon="text-t" label={t('roj.make.write')} onPress={write} size={TOOL} testID="roj-tool-text" />
                <MediaGlassButton icon="sticker" label={t('letters.paper.stickers')} onPress={() => (roomFor(things, 'sticker') ? setPicking(true) : onSaid(t('roj.make.full')))} size={TOOL} testID="roj-tool-sticker" />
                <Pressable
                  onPress={takeWord}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: hasWord }}
                  accessibilityLabel={`${t('dictionary.wordOfDay')}: ${dayWordKurdish(word, dialect)}`}
                  testID="roj-tool-word"
                  style={({ pressed }) => [styles.word, hasWord && styles.wordOn, pressed && { opacity: pressedDim }]}
                >
                  <SvgXml xml={wordXml} width={34} height={34} />
                </Pressable>
              </View>
            </ReachGroup>
          </View>
        ) : null}
        {tools && ground ? (
          <ReachGroup gap={spacing.sm}>
            <View style={[styles.grounds, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('roj.make.ground')}>
              {ROJ_GROUNDS.map((name, i) => (
                <Pressable
                  key={name}
                  onPress={() => choose(name)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: name === ground }}
                  accessibilityLabel={`${t('roj.make.ground')} ${t('roj.a11y.place', { n: i + 1, total: ROJ_GROUNDS.length })}`}
                  testID={`roj-ground-${name}`}
                  style={({ pressed }) => [styles.ground, name === ground && styles.groundOn, pressed && { opacity: pressedDim }]}
                >
                  <View style={styles.groundArt}>
                    <RojGroundArt ground={name} width={GROUND} />
                  </View>
                </Pressable>
              ))}
            </View>
          </ReachGroup>
        ) : null}
      </View>
      {writing ? <RojWrite key={writing.key ?? 'new'} start={writing.start} arabic={isRTL(locale)} onDone={written} /> : null}
      <BottomSheet visible={picking} onClose={() => setPicking(false)} title={t('letters.paper.stickers')} icon="sticker" testID="roj-stickers">
        <SheetScrollView>
          <StickerTray onPick={stick} full={!roomFor(things, 'sticker')} fullSaid={t('roj.make.full')} brief testID="roj-sticker-tray" />
        </SheetScrollView>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  stage: { position: 'absolute', overflow: 'hidden', borderRadius: radii.xl },
  bar: { position: 'absolute', left: spacing.ms, right: spacing.ms, top: spacing.ms, justifyContent: 'space-between' },
  tools: { gap: spacing.ms },
  word: { width: TOOL, height: TOOL, borderRadius: radii.pill, backgroundColor: '#FDFEFE', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'transparent' },
  wordOn: { borderColor: '#32D46B' },
  grounds: { position: 'absolute', left: spacing.ms, right: spacing.ms, bottom: spacing.ms, justifyContent: 'center', gap: spacing.sm },
  ground: { width: GROUND, height: GROUND, borderRadius: radii.pill, borderWidth: 3, borderColor: ON_MEDIA.rim, overflow: 'hidden' },
  groundOn: { borderColor: ON_MEDIA.ink },
  // The middle of the painting, where its light is.
  groundArt: { position: 'absolute', left: -3, top: -((GROUND * ROJ_H) / ROJ_W - GROUND) / 2 - 3 },
});
