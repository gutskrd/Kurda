import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { pageGroundOf, type LearnPage } from '@kurda/shared';
import { useAuth } from '../../auth/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { revealRiddle } from '../../lore/api';
import type { RootNavigation } from '../../navigation/rootStack';
import { useDirection } from '../../reports/direction';
import { heldDim, Rise } from '../../theme/MotionParts';
import { Pressable } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { fitted, radii, spacing, typography } from '../../theme/tokens';
import { WordsArt, inkOnPage } from '../WordsArt';
import type { PageRoom } from './PostPage';

/**
 * A page from Hevalo between the posts: a proverb with what it means, or a riddle whose answer waits behind a tap. Both
 * open their own page for more.
 */
export const LearnPageView = memo(function LearnPageView({ learn, width, height, room }: { learn: LearnPage; width: number; height: number; room: PageRoom }): React.JSX.Element {
  const { t, locale } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const { client, user, isGuest } = useAuth();
  const [answered, setAnswered] = useState(false);
  const ground = pageGroundOf(learn.slug);
  const ink = inkOnPage(ground);
  const riddle = learn.type === 'riddle';
  const meant = riddle ? learn.translations[locale]?.question : learn.translations[locale]?.translation;
  const answer = riddle ? learn.answer : null;
  const answerMeant = riddle ? learn.translations[locale]?.answer : null;
  const open = (): void => {
    if (riddle) navigation.navigate('Riddle', { slug: learn.slug });
    else navigation.navigate('Proverb', { slug: learn.slug });
  };
  const show = (): void => {
    setAnswered(true);
    // Asked for here as on the riddle's own page, so it can no longer be guessed for XP there.
    if (user && !isGuest) void revealRiddle(client, learn.slug);
  };
  return (
    <View style={{ width, height, overflow: 'hidden' }} testID="learn-page">
      <WordsArt
        postId={learn.slug}
        text={riddle ? learn.question : learn.text}
        width={width}
        height={height}
        bed={room.bottom + UNDER}
        mirrored={dir.rtl}
        room={{ top: room.top + spacing.xxl, bottom: room.bottom + UNDER + spacing.md, left: spacing.lg, right: spacing.lg }}
        most={Math.min(72, Math.round(width * 0.15))}
        least={22}
      />
      <Text allowFontScaling={false} style={[styles.kicker, dir.text, { top: room.top + spacing.md, color: ink }]}>
        {t(riddle ? 'page.riddle' : 'page.proverb')}
      </Text>
      <View style={[styles.under, { bottom: room.bottom + spacing.ml }]}>
        {meant ? (
          <Text allowFontScaling={false} numberOfLines={4} style={[styles.meant, dir.text, { color: ink }]}>
            {meant}
          </Text>
        ) : null}
        {answer ? (
          answered ? (
            <Rise delay={0}>
              <View style={[styles.answer, { borderColor: ink }]}>
                <Text allowFontScaling={false} style={[styles.answerText, dir.free, { color: ink }]}>
                  {answer}
                </Text>
                {answerMeant ? (
                  <Text allowFontScaling={false} style={[styles.meant, dir.text, { color: ink }]}>
                    {answerMeant}
                  </Text>
                ) : null}
              </View>
            </Rise>
          ) : (
            <Pressable onPress={show} accessibilityRole="button" testID="learn-page-answer" style={({ pressed }) => [styles.button, { alignSelf: dir.rtl ? 'flex-end' : 'flex-start', borderColor: ink }, pressed && heldDim]}>
              <Text allowFontScaling={false} style={[styles.buttonText, { color: ink }]}>
                {t('lore.riddle.seeAnswer')}
              </Text>
            </Pressable>
          )
        ) : (
          <Pressable onPress={open} accessibilityRole="button" testID="learn-page-open" style={({ pressed }) => [styles.button, { alignSelf: dir.rtl ? 'flex-end' : 'flex-start', borderColor: ink }, pressed && heldDim]}>
            <Text allowFontScaling={false} style={[styles.buttonText, { color: ink }]}>
              {t('page.more')}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
});

/** The room kept for what the words mean and the button under them. */
const UNDER = 168;

const styles = StyleSheet.create({
  kicker: { position: 'absolute', left: spacing.lg, right: spacing.lg, fontSize: typography.sizes.text, fontWeight: typography.weights.bold, opacity: 0.86 },
  under: { position: 'absolute', left: spacing.lg, right: spacing.lg, gap: spacing.md },
  meant: { fontSize: typography.sizes.text, lineHeight: 24, fontWeight: typography.weights.medium },
  button: { minHeight: 48, justifyContent: 'center', borderWidth: 2, borderRadius: radii.pill, paddingHorizontal: spacing.ml },
  buttonText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  answer: { gap: spacing.xs, borderTopWidth: 2, paddingTop: spacing.ms },
  answerText: { fontSize: fitted(typography.sizes.title, 0.86), lineHeight: 32, fontWeight: typography.weights.bold },
});
