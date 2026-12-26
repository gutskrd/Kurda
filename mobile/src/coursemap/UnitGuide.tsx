import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useModalSlide } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { describeError } from '../api/errors';
import type { LessonLang } from '@kurda/shared';
import { MarkdownView } from '../grammar/MarkdownView';
import { useI18n } from '../i18n/I18nContext';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { sectionLabel } from '../theme/fonts';
import { GradientBackground } from '../theme/glass';
import { ReachReset } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import type { SkillNode } from './types';
import { Loading } from '../theme/Loading';
import { Modal } from '../theme/Modal';

/**
 * A unit's guide (its skills' grammar notes) or one skill's tips, over the path. Each note is fetched the first
 * time it is shown and kept.
 */
export function UnitGuide({ guide, onClose }: { guide: { title: string; skills: SkillNode[] } | null; onClose: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const slide = useModalSlide();
  // A screen of its own with no tab bar under it, so the last note clears the home indicator.
  const bottom = useScreenBottomInset(spacing.lg);
  const [notes, setNotes] = useState<Record<string, { md: string; lang?: LessonLang } | { error: string }>>({});

  // The skills whose notes are not here yet; read, not watched, so only a new guide fetches again.
  const unread = useEffectEvent((skills: readonly SkillNode[]) =>
    skills.filter((skill) => {
      const have = notes[skill.skillId];
      return !(have && 'md' in have);
    }),
  );
  useEffect(() => {
    if (!guide) return;
    let live = true;
    for (const skill of unread(guide.skills)) {
      void client.get<{ grammarMd: string; lessonLang?: LessonLang }>(`/skills/${encodeURIComponent(skill.skillId)}/grammar`).then((res) => {
        if (!live) return;
        setNotes((n) => ({ ...n, [skill.skillId]: res.ok ? { md: res.data.grammarMd, lang: res.data.lessonLang } : { error: describeError(res.error, t) } }));
      });
    }
    return () => {
      live = false;
    };
  }, [guide, client, t]);

  return (
    <Modal visible={guide !== null} animationType={slide} onRequestClose={onClose}>
      {/* A screen of its own, so the path below caps nothing on it. */}
      <ReachReset>
        <GradientBackground>
          <View style={styles.screen}>
            <ScreenHeader title={guide?.title} onBack={onClose} leading="close" hairline />
            <ScrollView contentContainerStyle={[styles.body, { paddingBottom: bottom + spacing.lg }]}>
              {guide?.skills.map((skill) => {
                const note = notes[skill.skillId];
                return (
                  <View key={skill.skillId} style={styles.section}>
                    {guide.skills.length > 1 ? (
                      <Text style={[styles.skill, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
                        {skill.title}
                      </Text>
                    ) : null}
                    {!note ? (
                      <Loading />
                    ) : 'error' in note ? (
                      <Text style={[styles.error, dir.text, { color: colors.danger }]}>{note.error}</Text>
                    ) : (
                      <MarkdownView source={note.md} lang={note.lang} />
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </GradientBackground>
      </ReachReset>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.xl },
  section: { gap: spacing.sm },
  // The skill's name, quieter than the note's own heading.
  skill: { ...sectionLabel },
  error: { fontSize: typography.sizes.text },
});
