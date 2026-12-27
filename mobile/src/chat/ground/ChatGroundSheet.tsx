import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { CHAT_BACKGROUNDS, CHAT_BACKGROUNDS_MAX, type ChatBackground, type ChatBackgroundLook } from '@kurda/shared';
import { useAuth } from '../../auth/AuthContext';
import { useCanBuy } from '../../checkout/CheckoutProvider';
import type { PickedPicture } from '../../composer/picked';
import { haptic } from '../../feedback/haptics';
import { isPlusMember, plusOfferAllowed } from '../../gifts/nudges';
import { GroupAvatar } from '../../groups/GroupAvatar';
import { formatNumber } from '../../i18n/format';
import { useI18n } from '../../i18n/I18nContext';
import { allowsPictureCheck } from '../../legal/pictureCheck';
import type { RootNavigation } from '../../navigation/rootStack';
import { PLUS_PAGE_OPEN } from '../../plus/open';
import { Avatar } from '../../profile/Avatar';
import { useDirection } from '../../reports/direction';
import { BottomSheet, SheetScrollView } from '../../theme/BottomSheet';
import { ClayButton } from '../../theme/glass';
import { Icon, type IconName } from '../../theme/Icon';
import { PressableScale } from '../../theme/MotionParts';
import { Picture } from '../../theme/Picture';
import { PlusButton } from '../../theme/PlusButton';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { groundUri } from './ChatGround';
import { useGroundChanges, type ChatWhich, type ChatWith } from './chatGrounds';

/** Whether a chat's menu offers its background: to a member, in a chat that has one, and to somebody who may be told of Hevalo+. */
export function useGroundOffered(ground: ChatBackground | null): boolean {
  const { user } = useAuth();
  const canBuy = useCanBuy('plus') && PLUS_PAGE_OPEN;
  return ground !== null || isPlusMember(user) || (canBuy && plusOfferAllowed(user));
}

/** A photo from the phone's own picker, which hands over only the one chosen, so nothing has to be allowed first. */
async function pickPhoto(): Promise<PickedPicture | null> {
  const { launchImageLibraryAsync } = await import('expo-image-picker');
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const photo = picked.canceled ? null : picked.assets[0];
  return photo ? { uri: photo.uri, contentType: photo.mimeType ?? 'image/jpeg', width: photo.width, height: photo.height, bytes: photo.fileSize } : null;
}

type Chosen = { look: ChatBackgroundLook; photo?: PickedPicture };

/**
 * The background of a chat, which everybody in it sees: one of the ready-made ones, a photo, or none. A tap puts it
 * there at once. With three chats taken already, it shows those three first, and what was chosen goes here as soon as
 * one is taken off.
 */
export function ChatGroundSheet({
  visible,
  onClose,
  chat,
  ground,
  onReport,
}: {
  visible: boolean;
  onClose: () => void;
  chat: ChatWith;
  ground: ChatBackground | null;
  /** Reports somebody else's photo. */
  onReport: (ground: ChatBackground) => void;
}): React.JSX.Element {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const { own, put, takeOff } = useGroundChanges(visible);
  const canBuy = useCanBuy('plus') && PLUS_PAGE_OPEN;
  const member = isPlusMember(user);
  const offer = canBuy && plusOfferAllowed(user);
  const [waiting, setWaiting] = useState<Chosen | null>(null);
  const [busy, setBusy] = useState(false);
  const most = formatNumber(CHAT_BACKGROUNDS_MAX, locale);
  const others = (own ?? []).filter((one) => one.chat !== chat.chat || one.id !== chat.id);
  const theirs = ground !== null && ground.by.id !== user?.id;

  const close = (): void => {
    setWaiting(null);
    onClose();
  };

  const toPlus = (): void => {
    close();
    navigation.navigate('Plus', { from: 'chat' });
  };

  const choose = async (next: Chosen): Promise<void> => {
    haptic('select');
    if (others.length >= CHAT_BACKGROUNDS_MAX) return setWaiting(next);
    setBusy(true);
    const answer = await put(chat, next.look, next.photo);
    setBusy(false);
    // Another phone of theirs has taken the third place.
    if (answer === 'full') setWaiting(next);
  };

  const none = async (): Promise<void> => {
    haptic('select');
    setBusy(true);
    await takeOff(chat);
    setBusy(false);
  };

  const pick = async (): Promise<void> => {
    if (!(await allowsPictureCheck(t))) return;
    const photo = await pickPhoto();
    if (photo) await choose({ look: 'photo', photo });
  };

  const makeRoom = async (one: ChatWhich): Promise<void> => {
    haptic('select');
    const next = waiting;
    if (!(await takeOff(one)) || !next) return;
    setWaiting(null);
    await put(chat, next.look, next.photo);
  };

  const rule = ground?.checking ? t('chat.ground.checking') : member ? t('chat.ground.note', { count: most }) : t('chat.ground.plus', { count: most });
  const note = theirs ? `${t('chat.ground.by', { name: ground.by.name })} ${rule}` : rule;

  return (
    <BottomSheet visible={visible} onClose={close} title={waiting ? t('chat.ground.full', { count: most }) : t('chat.ground')} icon="image" onBack={waiting ? () => setWaiting(null) : undefined} testID="chat-ground-sheet">
      <SheetScrollView contentContainerStyle={styles.page}>
        {waiting ? (
          <>
            <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('chat.ground.fullBody')}</Text>
            {others.map((one) => (
              <View key={`${one.chat}:${one.id}`} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.surface }]}>
                {one.chat === 'group' ? <GroupAvatar name={one.name} size={FACE} photoUrl={one.avatarUrl} /> : <Avatar name={one.name} size={FACE} photoUrl={one.avatarUrl} />}
                <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                  {one.name}
                </Text>
                <ClayButton label={t('chat.ground.takeOff')} accessibilityLabel={t('chat.ground.takeOffWho', { name: one.name })} size="compact" onPress={() => void makeRoom(one)} />
              </View>
            ))}
          </>
        ) : (
          <>
            <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{note}</Text>
            {offer ? <PlusButton label={t('plus.cta')} testID="chat-ground-plus" onJoin={toPlus} /> : null}
            <GroundTiles
              ground={ground}
              busy={busy}
              own={member}
              offered={offer}
              onNone={() => void none()}
              onPhoto={member ? () => void pick() : toPlus}
              onLook={(look) => (member ? void choose({ look }) : toPlus())}
            />
            {theirs && ground.look === 'photo' ? <ClayButton label={t('chat.ground.report')} tone="neutral" onPress={() => (close(), onReport(ground))} testID="chat-ground-report" /> : null}
          </>
        )}
      </SheetScrollView>
    </BottomSheet>
  );
}

/** None, a photo, and the ready-made ones: the one that is on when the sheet opens stands first among them. */
function GroundTiles({
  ground,
  busy,
  own,
  offered,
  onNone,
  onPhoto,
  onLook,
}: {
  ground: ChatBackground | null;
  busy: boolean;
  /** Whether this person may put one there themselves; `offered` takes them to Hevalo+ instead. */
  own: boolean;
  offered: boolean;
  onNone: () => void;
  onPhoto: () => void;
  onLook: (look: ChatBackgroundLook) => void;
}): React.JSX.Element {
  const { user } = useAuth();
  const { t } = useI18n();
  const dir = useDirection();
  const [first] = useState(ground?.look);
  const here = ground?.look ?? null;
  const shown = [...CHAT_BACKGROUNDS].sort((a, b) => Number(b.look === first) - Number(a.look === first));
  const hint = own ? undefined : t('edit.hint.plus');
  const photo = here === 'photo' ? groundUri(ground) : null;
  return (
    <View style={[styles.tiles, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('chat.ground')}>
      <GroundTile label={t('chat.ground.none')} icon="close" chosen={here === null} disabled={busy || !ground?.mayTakeOff} onPress={onNone} testID="chat-ground-none" />
      {user?.knownAdult || photo ? (
        <GroundTile label={t('chat.ground.photo')} icon="image" uri={photo} chosen={here === 'photo'} disabled={busy || !user?.knownAdult || !(own || offered)} hint={hint} onPress={onPhoto} testID="chat-ground-photo" />
      ) : null}
      {shown.map(({ look, name }) => (
        <GroundTile
          key={look}
          label={name}
          kurdish
          uri={groundUri({ look, photo: null }, true)}
          chosen={here === look}
          disabled={busy || here === look || !(own || offered)}
          hint={hint}
          onPress={() => onLook(look)}
          testID={`chat-ground-${look}`}
        />
      ))}
    </View>
  );
}

function GroundTile({
  label,
  kurdish = false,
  icon,
  uri = null,
  chosen,
  disabled,
  hint,
  onPress,
  testID,
}: {
  label: string;
  /** The label is a picture's own name, in Kurmancî whatever the app's language. */
  kurdish?: boolean;
  icon?: IconName;
  uri?: string | null;
  chosen: boolean;
  disabled: boolean;
  hint?: string;
  onPress: () => void;
  testID: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.cell}>
      <PressableScale
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityLanguage={kurdish ? 'ku' : undefined}
        accessibilityHint={hint}
        accessibilityState={{ checked: chosen, disabled: disabled && !chosen }}
        style={[styles.tile, { backgroundColor: colors.surface }]}
        testID={testID}
      >
        {uri ? <Picture uri={uri} style={styles.picture} /> : null}
        {icon && !uri ? <Icon name={icon} size={26} color={colors.textPrimary} /> : null}
        {icon && !uri ? (
          <Text style={[styles.word, { color: colors.textPrimary, writingDirection: dir.rtl ? 'rtl' : 'ltr' }]} numberOfLines={2} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
            {label}
          </Text>
        ) : null}
        {chosen ? (
          <View style={[styles.ring, { borderColor: colors.primary }]}>
            <View style={[styles.gap, { borderColor: colors.surfaceRaised }]} />
          </View>
        ) : null}
        {chosen ? (
          <View style={[styles.tick, { backgroundColor: colors.primary, borderColor: colors.surfaceRaised }]}>
            <Icon name="check" size={14} color={colors.textOnPrimary} weight="bold" />
          </View>
        ) : null}
      </PressableScale>
    </View>
  );
}

const FACE = 44;
const TICK = 26;

const styles = StyleSheet.create({
  page: { paddingBottom: spacing.lg, gap: spacing.md },
  tiles: { flexWrap: 'wrap', marginHorizontal: -spacing.xs },
  cell: { width: '25%', padding: spacing.xs },
  tile: { aspectRatio: 0.72, borderRadius: radii.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  picture: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  word: { fontSize: typography.sizes.text, textAlign: 'center' },
  ring: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 3, borderRadius: radii.md },
  // A light line inside the ring, so that it is seen on a dark picture too.
  gap: { flex: 1, borderWidth: 2, borderRadius: radii.sm },
  tick: { position: 'absolute', top: spacing.sm, right: spacing.sm, width: TICK, height: TICK, borderWidth: 2, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  line: { fontSize: typography.sizes.text, lineHeight: typography.sizes.text * 1.4 },
  row: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, padding: spacing.ms },
  name: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
