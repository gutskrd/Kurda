import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Alert, StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET, reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useSheetColors } from '../letters/PaperSheet';
import { useDirection } from '../reports/direction';
import { ActionMenu } from '../theme/ActionMenu';
import type { SheetAction } from '../theme/actionSheet';
import { heldDim } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { Pressable } from '../theme/Pressable';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { Tool } from './ComposerParts';
import type { usePostPaper } from './usePostPaper';

/**
 * The bar over the composer's foot, above the keyboard. While a post has one page it holds the tools: Photos, Camera,
 * Stickers, Voice, Poll and a new page, glyphs alone at the post row's size. With two pages or more it holds the pages instead,
 * as small numbered sheets of the post's own paper to turn to, the new page after them, and a "⋯" for the page in hand.
 *
 * A post carries pictures, a poll or several pages, one of them, and a voice beside any. An off tool still answers a press, saying why, rather
 * than ignoring it. Each press is felt as a light knock.
 */
export interface ComposerBarProps {
  desk: Pick<ReturnType<typeof usePostPaper>, 'page' | 'keys' | 'paper' | 'isEmpty' | 'turnTo' | 'addPage' | 'movePage' | 'removePage'>;
  /** The most pages this post may have; 1 where it can have no second one. */
  maxPages: number;
  /** No room for another picture. */
  noRoom: boolean;
  /** Whether the camera is offered; not to a teen whose parent turned posting off. */
  camera: boolean;
  /** Whether a poll can be added: only to a new post, since a poll cannot be edited in. */
  pollOffered: boolean;
  /** A poll is being written, so pictures and pages cannot be added. */
  pollOn: boolean;
  /** Pictures are on the post, so a poll and pages cannot be added. */
  pictures: boolean;
  onPictures: () => void;
  onCamera: () => void;
  onStickers: () => void;
  onPoll: () => void;
  /** Starts a recording; `voiced` once the post has one, which another then takes the place of. */
  onVoice: () => void;
  voiced: boolean;
  /** Told once another page is on the desk, whose words come next. */
  onTurned: () => void;
  /** The chip with the post's tags (TagPicker.tsx), at the bar's end. */
  tags?: ReactNode;
}

export function ComposerBar(props: ComposerBarProps): React.JSX.Element {
  const { desk, maxPages, noRoom, camera, pollOffered, pollOn, pictures, onPictures, onCamera, onStickers, onPoll, onVoice, voiced, onTurned, tags } = props;
  const { t, locale } = useI18n();
  const dir = useDirection();
  /** A tool's press: felt and done, or refused with the reason. */
  const press = (refusal: string | null, then: () => void) => () => {
    if (refusal) {
      haptic('wrong');
      showNotice(refusal);
      return;
    }
    haptic('tap');
    then();
  };
  const noPictures = pollOn ? t('composer.picturesOffPoll') : null;
  const several = desk.keys.length > 1;
  const noPage = pictures
    ? t('composer.pages.offPictures')
    : pollOn
      ? t('composer.pages.offPoll')
      : desk.keys.length >= maxPages && !desk.isEmpty(desk.keys.length - 1)
        ? t('composer.pages.full', { max: formatNumber(maxPages, locale) })
        : null;
  const newPage = (
    <Tool
      icon="page-plus"
      label={t('composer.pages.add')}
      off={noPage !== null}
      hint={noPage}
      onPress={press(noPage, () => {
        desk.addPage();
        onTurned();
      })}
      testID="composer-page-add"
    />
  );
  const voice = <Tool icon="microphone" label={t('composer.voice.add')} on={voiced} onPress={press(null, onVoice)} testID="composer-voice-add" />;
  if (several && !pictures) return <Pages desk={desk} onTurned={onTurned} newPage={newPage} voice={voice} tags={tags} />;
  return (
    <View style={[styles.bar, { flexDirection: dir.row }]} testID="composer-tools">
      <Tool icon="image" label={t('composer.addPicture')} disabled={noRoom && !pollOn} off={pollOn} hint={noPictures} onPress={press(noPictures, onPictures)} />
      {camera ? (
        <Tool icon="camera" label={t('postCamera.take')} disabled={noRoom && !pollOn} off={pollOn} hint={noPictures} onPress={press(noPictures, onCamera)} />
      ) : null}
      <Tool icon="sticker" label={t('composer.stickers.add')} onPress={press(null, onStickers)} />
      {voice}
      {pollOffered ? (
        <Tool
          icon="poll"
          label={t('composer.addPoll')}
          on={pollOn}
          off={pictures}
          hint={pictures ? t('composer.pollOffPictures') : null}
          onPress={press(pictures ? t('composer.pollOffPictures') : null, onPoll)}
        />
      ) : null}
      {maxPages > 1 ? newPage : null}
      {tags ? <View style={[styles.end, { flexDirection: dir.row }]}>{tags}</View> : null}
    </View>
  );
}

/** The pages side by side, in reading order, with the new page after them and the "⋯" at the bar's end. */
function Pages({
  desk,
  onTurned,
  newPage,
  voice,
  tags,
}: Pick<ComposerBarProps, 'desk' | 'onTurned' | 'tags'> & { newPage: React.JSX.Element; voice: React.JSX.Element }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const sheet = useSheetColors(desk.paper);
  const scroller = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const total = desk.keys.length;
  const { page } = desk;

  // The page in hand stays in sight, in the middle where there is room on both sides.
  const across = (total + 1) * MIN_TOUCH_TARGET;
  useEffect(() => {
    if (width <= 0) return;
    const from = dir.rtl ? across - (page + 1) * MIN_TOUCH_TARGET : page * MIN_TOUCH_TARGET;
    const middle = from + MIN_TOUCH_TARGET / 2 - width / 2;
    scroller.current?.scrollTo({ x: Math.max(0, Math.min(across - width, middle)), animated: !reduce });
  }, [page, across, width, dir.rtl, reduce]);

  const turnTo = (to: number): void => {
    if (to === page) return;
    haptic('select');
    desk.turnTo(to);
    onTurned();
  };
  const move = (to: number): void => {
    haptic('select');
    desk.movePage(page, to);
    AccessibilityInfo.announceForAccessibility?.(t('post.pageOf', { n: formatNumber(to + 1, locale), total: formatNumber(total, locale) }));
  };
  const remove = (): void => {
    if (desk.isEmpty(page)) return desk.removePage(page);
    Alert.alert(t('composer.pages.deleteTitle', { n: formatNumber(page + 1, locale) }), t('composer.pages.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => desk.removePage(page) },
    ]);
  };
  const actions: SheetAction[] = [
    ...(page > 0 ? [{ label: t('composer.pages.earlier'), symbol: dir.rtl ? 'chevron.right' : 'chevron.left', onPress: () => move(page - 1) }] : []),
    ...(page < total - 1 ? [{ label: t('composer.pages.later'), symbol: dir.rtl ? 'chevron.left' : 'chevron.right', onPress: () => move(page + 1) }] : []),
    { label: t('composer.pages.delete'), symbol: 'trash', destructive: true, group: 1, onPress: remove },
  ];
  const place = (n: number): string => t('post.pageOf', { n: formatNumber(n + 1, locale), total: formatNumber(total, locale) });

  return (
    <View style={[styles.bar, { flexDirection: dir.row }]} testID="composer-pages">
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={[PAGE_ROOM.scroller, styles.pages]}
        contentContainerStyle={[PAGE_ROOM.content, styles.row, { flexDirection: dir.row }]}
        accessibilityLabel={t('composer.pages.label')}
      >
        {desk.keys.map((key, i) => (
          <Pressable
            key={key}
            onPress={() => turnTo(i)}
            accessibilityRole="button"
            accessibilityLabel={place(i)}
            accessibilityState={{ selected: i === page }}
            style={({ pressed }) => [styles.reach, pressed && heldDim]}
            testID={`composer-page-${i}`}
          >
            <View style={[styles.ring, { borderColor: i === page ? colors.accentText : 'transparent' }]}>
              <View style={[styles.sheet, { backgroundColor: sheet.sheet, borderColor: sheet.edge }]}>
                <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.number, { color: sheet.ink }]}>
                  {formatNumber(i + 1, locale)}
                </Text>
              </View>
            </View>
          </Pressable>
        ))}
        {newPage}
      </ScrollView>
      {voice}
      <ActionMenu title={place(page)} actions={actions} cancel={t('common.cancel')}>
        {(open) => <Tool icon="more" label={t('composer.pages.options', { n: formatNumber(page + 1, locale) })} onPress={open} testID="composer-page-menu" />}
      </ActionMenu>
      {tags}
    </View>
  );
}

const PAGE_ROOM = reachRoom(0);

const styles = StyleSheet.create({
  bar: { height: MIN_TOUCH_TARGET, alignItems: 'center', paddingHorizontal: spacing.xs + 2 },
  // In line with Post under it.
  end: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.sm + 2 },
  pages: { flex: 1 },
  row: { flexGrow: 1 },
  reach: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  // The ring keeps its room round every sheet, so none moves as another is turned to.
  ring: { padding: 2, borderWidth: 2, borderRadius: radii.sm },
  sheet: { width: 28, height: 34, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.xs, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
