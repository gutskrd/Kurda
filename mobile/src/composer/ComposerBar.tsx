import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Image, StyleSheet, View, type AlertButton } from 'react-native';
import { MIN_TOUCH_TARGET, reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useSheetColors } from '../letters/PaperSheet';
import { useDirection } from '../reports/direction';
import { Alert } from '../theme/Alert';
import { ActionMenu } from '../theme/ActionMenu';
import type { SheetAction } from '../theme/actionSheet';
import { heldDim } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { ScrollView } from '../theme/Scroll';
import { glassOver } from '../theme/ClearGlass';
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
 * A page is a photo, words or the post's poll (PageKinds.tsx), and its small sheet shows which. An off tool still
 * answers a press, saying why, rather than ignoring it. Each press is felt as a light knock.
 */
export interface ComposerBarProps {
  desk: Pick<ReturnType<typeof usePostPaper>, 'page' | 'keys' | 'kinds' | 'album' | 'order' | 'paper' | 'ground' | 'isEmpty' | 'turnTo' | 'addPage' | 'movePage'>;
  /** Takes a page out, with the picture or the poll it holds. */
  onRemovePage: (page: number) => void;
  /** Where one of the post's pictures is, by name. */
  uriOf: (picture: string) => string | null;
  /** The most pages this post may have; 1 where it can have no second one. */
  maxPages: number;
  /** No room for another picture. */
  noRoom: boolean;
  /** Whether the camera is offered; not to a teen whose parent turned posting off. */
  camera: boolean;
  /** Whether a poll can be added: only to a new post, since a poll cannot be edited in. */
  pollOffered: boolean;
  /** A poll is being written. */
  pollOn: boolean;
  onPictures: () => void;
  onCamera: () => void;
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
  const { desk, maxPages, noRoom, camera, pollOffered, pollOn, onRemovePage, uriOf, onPictures, onCamera, onPoll, onVoice, voiced, onTurned, tags } = props;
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
  // An album's pictures are a page each as soon as another page joins them.
  const pages = desk.album ? desk.order.length : desk.keys.length;
  const noPage = pages >= maxPages && (desk.album || !desk.isEmpty(pages - 1)) ? t('composer.pages.full', { max: formatNumber(maxPages, locale) }) : null;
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
  if (desk.keys.length > 1) return <Pages desk={desk} fixed={!pollOffered} onRemovePage={onRemovePage} uriOf={uriOf} onTurned={onTurned} newPage={newPage} voice={voice} tags={tags} />;
  return (
    <View style={[styles.bar, { flexDirection: dir.row }]} testID="composer-tools">
      <Tool icon="image" label={t('composer.addPicture')} disabled={noRoom} onPress={press(null, onPictures)} />
      {camera ? <Tool icon="camera" label={t('postCamera.take')} disabled={noRoom} onPress={press(null, onCamera)} /> : null}
      {voice}
      {pollOffered ? <Tool icon="poll" label={t('composer.addPoll')} on={pollOn} onPress={press(desk.album && !pollOn ? noPage : null, onPoll)} /> : null}
      {maxPages > 1 ? newPage : null}
      {tags ? <View style={[styles.end, { flexDirection: dir.row }]}>{tags}</View> : null}
    </View>
  );
}

/** The pages side by side, in reading order, with the new page after them and the "⋯" at the bar's end. */
function Pages({
  desk,
  fixed,
  onRemovePage,
  uriOf,
  onTurned,
  newPage,
  voice,
  tags,
}: Pick<ComposerBarProps, 'desk' | 'onRemovePage' | 'uriOf' | 'onTurned' | 'tags'> & {
  /** Its poll cannot be taken out any more. */
  fixed: boolean;
  newPage: React.JSX.Element;
  voice: React.JSX.Element;
}): React.JSX.Element {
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
    if (desk.isEmpty(page)) return onRemovePage(page);
    const answers: AlertButton[] = [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => onRemovePage(page) },
    ];
    const over = { userInterfaceStyle: glassOver(desk.ground) };
    Alert.alert(t('composer.pages.deleteTitle', { n: formatNumber(page + 1, locale) }), t('composer.pages.deleteBody'), answers, over);
  };
  const actions: SheetAction[] = [
    ...(page > 0 ? [{ label: t('composer.pages.earlier'), symbol: dir.rtl ? 'chevron.right' : 'chevron.left', onPress: () => move(page - 1) }] : []),
    ...(page < total - 1 ? [{ label: t('composer.pages.later'), symbol: dir.rtl ? 'chevron.left' : 'chevron.right', onPress: () => move(page + 1) }] : []),
    ...(fixed && desk.kinds[page] === 'poll' ? [] : [{ label: t('composer.pages.delete'), symbol: 'trash', destructive: true, group: 1, onPress: remove }]),
  ];
  /** What stands on a page's small sheet: its photo, a glyph where it is to have one or holds the poll, else its number. */
  const small = (i: number): React.JSX.Element => {
    const held = desk.kinds[i];
    const uri = held && held !== 'poll' && held.picture ? uriOf(held.picture) : null;
    if (uri) return <Image source={{ uri }} style={styles.photo} resizeMode="cover" accessibilityIgnoresInvertColors />;
    if (held) return <Icon name={held === 'poll' ? 'poll' : 'camera'} size={18} color={sheet.ink} />;
    return (
      <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.number, { color: sheet.ink }]}>
        {formatNumber(i + 1, locale)}
      </Text>
    );
  };
  const kindOf = (i: number): string | null => (desk.kinds[i] ? t(desk.kinds[i] === 'poll' ? 'postStart.poll' : 'roj.make.photo') : null);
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
            accessibilityLabel={[place(i), kindOf(i)].filter(Boolean).join(', ')}
            accessibilityState={{ selected: i === page }}
            style={({ pressed }) => [styles.reach, pressed && heldDim]}
            testID={`composer-page-${i}`}
          >
            <View style={[styles.ring, { borderColor: i === page ? colors.accentText : 'transparent' }]}>
              <View style={[styles.sheet, { backgroundColor: sheet.sheet, borderColor: sheet.edge }]}>
                {small(i)}
              </View>
            </View>
          </Pressable>
        ))}
        {newPage}
      </ScrollView>
      {voice}
      <ActionMenu title={place(page)} actions={actions} cancel={t('common.cancel')} ground={desk.ground}>
        {(open) => <Tool icon="more" label={t('composer.pages.options', { n: formatNumber(page + 1, locale) })} onPress={open} testID="composer-page-menu" />}
      </ActionMenu>
      {tags ? <View style={styles.last}>{tags}</View> : null}
    </View>
  );
}

const PAGE_ROOM = reachRoom(0);

const styles = StyleSheet.create({
  bar: { height: MIN_TOUCH_TARGET, alignItems: 'center', paddingHorizontal: spacing.xs + 2 },
  // In line with Post under it.
  end: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.sm + 2 },
  last: { paddingHorizontal: spacing.sm + 2 },
  pages: { flex: 1 },
  row: { flexGrow: 1 },
  reach: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  // The ring keeps its room round every sheet, so none moves as another is turned to.
  ring: { padding: 2, borderWidth: 2, borderRadius: radii.sm },
  sheet: { width: 28, height: 34, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.xs, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  number: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
