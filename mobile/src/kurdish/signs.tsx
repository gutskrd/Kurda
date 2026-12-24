/**
 * "Kurdish and you" on the phone (shared kurdish-sign.ts): the four pictures with their words, the sheet they are chosen
 * from, the row on your own profile that opens it, and the words a friend reads on yours.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { KURDISH_SIGNS, kurdishSignSvg, type KurdishSign } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useIntents } from '../api/optimistic';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useClosedHere } from '../parental/supervision';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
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
 * On your own profile: what your friends read about you and Kurdish, or the way to say it. Shown at once and saved behind;
 * a refusal puts the last answer back and says so. Not there where the account can have no friends to see it.
 */
export function OwnSign({ sign, onSaved }: { sign: KurdishSign | null | undefined; onSaved: (sign: KurdishSign | null) => void }): React.JSX.Element | null {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const closed = useClosedHere('friends') !== null;
  const [open, setOpen] = useState(false);
  const answer = useIntents<'sign', KurdishSign | null>(async (_, wanted) => {
    const res = await client.patch('/me', { kurdishSign: wanted });
    if (res.ok) onSaved(wanted);
    return res;
  });
  // An older server does not know the question.
  if (closed || sign === undefined) return null;
  const shown = answer.shown('sign', sign);

  const choose = (next: KurdishSign | null): void => {
    setOpen(false);
    if (next === shown) return;
    haptic('select');
    answer.want('sign', next, sign);
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={shown ? `${t('kurdishYou.title')}, ${t(SIGN_WORDS[shown].label)}` : t('kurdishYou.title')}
        reachSize={{ height: OWN_ART }}
        style={({ pressed }) => [styles.own, { flexDirection: dir.row, alignSelf: dir.row === 'row' ? 'flex-start' : 'flex-end' }, pressed && heldDim]}
        testID="profile-sign"
      >
        <SignPicture sign={shown ?? 'speak'} size={OWN_ART} />
        <Text style={[styles.ownText, { color: colors.textPrimary }, !shown && styles.ask]}>{t(shown ? SIGN_WORDS[shown].label : 'kurdishYou.title')}</Text>
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={t('kurdishYou.title')} contentStyle={styles.sheet} testID="sign-sheet">
        <SignTiles value={shown} onChange={choose} />
        <Text style={[styles.note, { color: colors.textSecondary }]}>{t('kurdishYou.friends')}</Text>
        {shown ? <ClayButton label={t('kurdishYou.off')} variant="outline" size="large" onPress={() => choose(null)} testID="sign-off" /> : null}
      </BottomSheet>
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
      <SignPicture sign={sign} size={centred ? 56 : 44} />
      <Text style={[styles.friendText, centred ? styles.centred : dir.text, { color: colors.textPrimary }]}>{t(SIGN_WORDS[sign].says)}</Text>
    </View>
  );
}

const OWN_ART = 28;

const styles = StyleSheet.create({
  tiles: { flexWrap: 'wrap', gap: spacing.sm },
  // Two a row whatever the width, both as tall as the longer words need, with the pictures in line.
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 136, borderRadius: radii.lg, borderWidth: 2, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.ms, paddingHorizontal: spacing.sm },
  tileText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  sheet: { gap: spacing.md },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  own: { alignItems: 'center', gap: spacing.sm, maxWidth: '100%' },
  ownText: { flexShrink: 1, fontSize: typography.sizes.text },
  ask: { fontWeight: typography.weights.semibold },
  friend: { alignItems: 'center', gap: spacing.sm },
  friendCentred: { alignSelf: 'stretch' },
  friendText: { flexShrink: 1, fontSize: typography.sizes.text, lineHeight: 22 },
  centred: { textAlign: 'center' },
});
