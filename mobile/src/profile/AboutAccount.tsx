/**
 * "About this account", behind a profile's three dots: since when they are here, where they are from, their streak and
 * how they live with Kurdish. The profile itself keeps to the person and their posts.
 */
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { countryName, fireLevel, type KurdishSign } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber, sideBySide } from '../i18n/format';
import { FriendSign, OwnSignRow, SignChoice, useOwnSign } from '../kurdish/signs';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { SealedName } from '../social/SealedName';
import { BottomSheet } from '../theme/BottomSheet';
import { Fire } from '../theme/Fire';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { Avatar } from './Avatar';
import { Flag } from './cosmetic-parts';
import { atHandle } from './handle';

export interface AboutPerson {
  name: string;
  username: string;
  photoUrl?: string | null;
  member?: boolean;
  joinedYear?: number | null;
  country?: string | null;
  streak?: number | null;
  /** How they live with Kurdish, sent to their friends. */
  sign?: KurdishSign | null;
}

/** What a profile as the server sends it says of all that. */
export interface AboutFacts {
  username: string;
  displayName: string | null;
  avatarUrl?: string | null;
  premium?: boolean;
  joinedYear?: number;
  country?: string | null;
  streak?: number;
  kurdishSign?: KurdishSign | null;
}

export const aboutOf = (profile: AboutFacts): AboutPerson => ({
  name: shownName(profile),
  username: profile.username,
  photoUrl: profile.avatarUrl,
  member: profile.premium,
  joinedYear: profile.joinedYear,
  country: profile.country,
  streak: profile.streak,
  sign: profile.kurdishSign,
});

export function AboutAccount({
  person,
  own,
  visible,
  onClose,
}: {
  person: AboutPerson;
  /** Your own account: what friends read about your Kurdish, and where a new answer goes. */
  own?: { sign: KurdishSign | null | undefined; onSaved: (sign: KurdishSign | null) => void };
  visible: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [choosing, setChoosing] = useState(false);
  const answer = useOwnSign(own?.sign, own?.onSaved);
  const close = (): void => {
    onClose();
    setChoosing(false);
  };
  const days = person.streak ?? 0;
  const count = formatNumber(days, locale);
  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={t(choosing ? 'kurdishYou.title' : 'profile.about')}
      onBack={choosing ? () => setChoosing(false) : undefined}
      contentStyle={choosing ? styles.choice : styles.sheet}
      testID="about-account"
    >
      {choosing && answer ? (
        <SignChoice
          shown={answer.shown}
          onChoose={(sign) => {
            answer.choose(sign);
            setChoosing(false);
          }}
        />
      ) : (
        <>
          <View style={[styles.who, { flexDirection: dir.row }]}>
            <Avatar name={person.name} size={FACE} photoUrl={person.photoUrl} />
            <View style={styles.names}>
              <SealedName member={person.member}>
                <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
                  {person.name}
                </Text>
              </SealedName>
              <Text style={[styles.text, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
                {atHandle(person.username)}
              </Text>
            </View>
          </View>
          {person.joinedYear ? <Fact art={<Icon name="calendar" size={GLYPH} />} words={t('profile.joined', { year: person.joinedYear })} testID="about-joined" /> : null}
          {person.country ? <Fact art={<Flag code={person.country} />} words={countryName(person.country, locale) ?? person.country} testID="about-country" /> : null}
          {days > 0 ? (
            <Fact
              art={<Fire size={GLYPH} level={fireLevel(days)} />}
              words={sideBySide([t('profile.stat.streak'), t(days === 1 ? 'profile.stat.streakDay' : 'profile.stat.streakDays', { count })], locale)}
              testID="about-streak"
            />
          ) : null}
          {person.sign ? <FriendSign sign={person.sign} /> : null}
          {answer ? <OwnSignRow shown={answer.shown} onPress={() => setChoosing(true)} /> : null}
        </>
      )}
    </BottomSheet>
  );
}

/** One thing about them: its picture in a column of pictures, and its words. */
function Fact({ art, words, testID }: { art: ReactNode; words: string; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.fact, { flexDirection: dir.row }]} testID={testID}>
      <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {art}
      </View>
      <Text style={[styles.text, styles.words, dir.text, { color: colors.textPrimary }]}>{words}</Text>
    </View>
  );
}

const FACE = 56;
const GLYPH = 24;

const styles = StyleSheet.create({
  sheet: { gap: spacing.ms },
  choice: { gap: spacing.md },
  who: { alignItems: 'center', gap: spacing.ms, marginBottom: spacing.xs },
  names: { flex: 1, minWidth: 0, gap: spacing.xs },
  name: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  text: { fontSize: typography.sizes.text },
  fact: { alignItems: 'center', gap: spacing.ms, minHeight: 44 },
  // As wide as the Kurdish sign's picture, so every row's words start on one line.
  art: { width: 44, alignItems: 'center' },
  words: { flex: 1 },
});
