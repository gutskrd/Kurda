/**
 * "Kurdish and you" on the phone (shared kurdish-sign.ts): the four pictures with their words, the tiles they are chosen
 * from, your own row that opens them, and the words a friend reads on yours.
 */
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { KURDISH_SIGNS, kurdishSignSvg, type KurdishSign } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useIntents } from '../api/optimistic';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useClosedHere } from '../parental/supervision';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { ClayButton } from '../theme/glass';
import { pressedDim } from '../theme/motion';
import { radii, spacing, typography } from '../theme/tokens';
import { SIGN_WORDS } from './words';

export function SignPicture({ sign, size }: { sign: KurdishSign; size: number }): React.JSX.Element {
  const { scheme } = useTheme();
  const xml = useMemo(() => kurdishSignSvg({ sign, dark: scheme === 'dark', size, idPrefix: `ks-${sign}-${size}-` }), [sign, scheme, size]);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}

const TILE_ART = 72;

/** The four answers in a square of equal tiles, so none is above another. One tap chooses. */
export function SignTiles({ value, onChange }: { value: KurdishSign | null; onChange: (sign: KurdishSign) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('kurdishYou.title')} style={[styles.tiles, { flexDirection: dir.row }]}>
      <ReachGroup gap={spacing.sm} rowGap={spacing.sm}>
        {KURDISH_SIGNS.map((sign) => {
          const on = sign === value;
          return (
            <Pressable
              key={sign}
              onPress={() => onChange(sign)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={t(SIGN_WORDS[sign].label)}
              haptic={false}
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: on ? colors.chosenFill : colors.controlTrack, borderColor: on ? colors.chosenEdge : 'transparent', opacity: pressed ? pressedDim : 1 },
              ]}
              testID={`sign-${sign}`}
            >
              <SignPicture sign={sign} size={TILE_ART} />
              <Text style={[styles.tileText, { color: on ? colors.chosenInk : colors.textPrimary }]}>{t(SIGN_WORDS[sign].label)}</Text>
            </Pressable>
          );
        })}
      </ReachGroup>
    </View>
  );
}

/**
 * Your own answer and the way to change it, shown at once and saved behind; a refusal puts the last answer back and says
 * so. Null where the account can have no friends to see it, and on an older server, which does not know the question.
 */
export function useOwnSign(
  sign: KurdishSign | null | undefined,
  onSaved?: (sign: KurdishSign | null) => void,
): { shown: KurdishSign | null; choose: (next: KurdishSign | null) => void } | null {
  const { client } = useAuth();
  const closed = useClosedHere('friends') !== null;
  const answer = useIntents<'sign', KurdishSign | null>(async (_, wanted) => {
    const res = await client.patch('/me', { kurdishSign: wanted });
    if (res.ok) onSaved?.(wanted);
    return res;
  });
  if (closed || sign === undefined) return null;
  const shown = answer.shown('sign', sign);
  return {
    shown,
    choose: (next) => {
      if (next === shown) return;
      haptic('select');
      answer.want('sign', next, sign);
    },
  };
}

/** What your friends read about you and Kurdish, or the question while it is not answered; a tap opens the four answers. */
export function OwnSignRow({ shown, onPress }: { shown: KurdishSign | null; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={shown ? `${t('kurdishYou.title')}, ${t(SIGN_WORDS[shown].label)}` : t('kurdishYou.title')}
      style={({ pressed }) => [styles.friend, { flexDirection: dir.row }, pressed && heldDim]}
      testID="profile-sign"
    >
      <View style={styles.rowArt}>
        <SignPicture sign={shown ?? 'speak'} size={ROW_ART} />
      </View>
      <Text style={[styles.friendText, styles.ownText, dir.text, { color: colors.textPrimary }]}>{t(shown ? SIGN_WORDS[shown].label : 'kurdishYou.title')}</Text>
      <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={18} tone="secondary" grows />
    </Pressable>
  );
}

/** The four answers with who reads them, and the way to take yours off. */
export function SignChoice({ shown, onChoose }: { shown: KurdishSign | null; onChoose: (sign: KurdishSign | null) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <>
      <SignTiles value={shown} onChange={onChoose} />
      <Text style={[styles.note, { color: colors.textSecondary }]}>{t('kurdishYou.friends')}</Text>
      {shown ? <ClayButton label={t('kurdishYou.off')} variant="outline" size="large" onPress={() => onChoose(null)} testID="sign-off" /> : null}
    </>
  );
}

/** On a friend's profile and in a chat not begun yet: their picture and their own words. */
export function FriendSign({ sign, centred = false }: { sign: KurdishSign; centred?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.friend, centred ? styles.friendCentred : { flexDirection: dir.row }]} testID="friend-sign">
      <View style={centred ? null : styles.rowArt}>
        <SignPicture sign={sign} size={centred ? 56 : ROW_ART} />
      </View>
      <Text style={[styles.friendText, centred ? styles.centred : dir.text, { color: colors.textPrimary }]}>{t(SIGN_WORDS[sign].says)}</Text>
    </View>
  );
}

/** The picture in a row, on a friend's page and on yours. */
const ROW_ART = 32;
/** The column it stands in, the same as the other facts' pictures in the sheet about an account. */
const ROW_ROOM = 44;

const styles = StyleSheet.create({
  tiles: { flexWrap: 'wrap', gap: spacing.sm },
  // Two a row whatever the width, both as tall as the longer words need, with the pictures in line.
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 136, borderRadius: radii.lg, borderWidth: 2, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.ms, paddingHorizontal: spacing.sm },
  tileText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  ownText: { flex: 1 },
  friend: { alignItems: 'center', gap: spacing.ms, minHeight: ROW_ROOM },
  rowArt: { width: ROW_ROOM, alignItems: 'center' },
  friendCentred: { alignSelf: 'stretch' },
  friendText: { flexShrink: 1, fontSize: typography.sizes.text, lineHeight: 22 },
  centred: { textAlign: 'center' },
});
