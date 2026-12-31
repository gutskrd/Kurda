/**
 * The language a learner's Kurmancî lessons explain themselves in (shared lesson-langs.ts): the choice in Settings, and
 * the one calm question before a first lesson when the account is in Kurmancî and none is chosen yet. Each language is
 * written in itself and set its own way, since people look for theirs by its own name, with the phone's language
 * picked to start with.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { lessonLangDir, lessonLangFromTags, lessonLangName, offeredLessonLangs, type LessonLang } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { describeError } from '../api/errors';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { haptic } from '../feedback/haptics';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { heldDim } from '../theme/MotionParts';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { radii, spacing, typography } from '../theme/tokens';
import { SettingsChoice, SettingsSection } from '../settings/list';
import { useOfflineLine } from '../net/saysOffline';

/** The phone's language, if lessons come in it, for the question to start on; English otherwise. */
export function phoneLessonLang(): LessonLang {
  try {
    return lessonLangFromTags([new Intl.DateTimeFormat().resolvedOptions().locale]);
  } catch {
    return 'en';
  }
}

/** Whether a learner must be asked before a lesson: the server says their account has no lesson language. */
export function asksForLessonLang(user: { lessonLang?: LessonLang | null } | null): boolean {
  return user !== null && user.lessonLang === null;
}

/** The lesson languages as rows to pick one from, each in its own name and direction, the chosen one ticked. */
function LangRows({ value, onChange, disabled }: { value: LessonLang; onChange: (lang: LessonLang) => void; disabled: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View accessibilityRole="radiogroup">
      {offeredLessonLangs(value).map((code) => {
        const chosen = code === value;
        const rtl = lessonLangDir(code) === 'rtl';
        return (
          <Pressable
            key={code}
            onPress={() => {
              if (chosen) return;
              haptic('select');
              onChange(code);
            }}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen, disabled }}
            accessibilityLabel={lessonLangName(code)}
            accessibilityLanguage={code}
            style={({ pressed }) => [styles.row, { flexDirection: dir.row, borderBottomColor: colors.separator }, pressed && heldDim]}
            testID={`lesson-lang-${code}`}
          >
            <Text style={[styles.name, rtl ? styles.rtl : styles.ltr, { color: colors.textPrimary }]}>{lessonLangName(code)}</Text>
            {chosen ? <Icon name="check" size={20} color={colors.primary} /> : <View style={styles.tick} />}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Asked once, before a lesson opens, when the account is in Kurmancî and has no lesson language: a calm sheet of the
 * eight, the phone's language picked. Saved to the account, so Settings shows it and every device knows; closing it
 * goes back the way the learner came.
 */
export function LessonLanguageSheet({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { client, refreshUser } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [chosen, setChosen] = useState<LessonLang>(phoneLessonLang);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useOfflineLine(failed);

  const start = async (): Promise<void> => {
    setBusy(true);
    setFailed(null);
    const res = await client.patch('/me', { lessonLocale: chosen });
    if (res.ok) {
      // the lesson opens once the account says it has one
      await refreshUser();
      return;
    }
    setBusy(false);
    setFailed(describeError(res.error, t));
  };

  return (
    <BottomSheet visible onClose={onClose} title={t('lessonLang.ask.title')} testID="lesson-lang-sheet">
      <SheetScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.lead, dir.text, { color: colors.textSecondary }]}>{t('lessonLang.ask.body')}</Text>
        <LangRows value={chosen} onChange={setChosen} disabled={busy} />
        {failed ? <Text style={[styles.lead, dir.text, { color: colors.danger }]}>{failed}</Text> : null}
        <ClayButton label={t('lessonLang.ask.start')} tone="primary" onPress={() => void start()} busy={busy} testID="lesson-lang-start" />
      </SheetScrollView>
    </BottomSheet>
  );
}

/**
 * The Settings page: saved to the account at once, so it follows the learner to every device; lessons opened from now
 * on come in it. A refusal puts the last saved one back and says why.
 */
export function LessonLanguageList(): React.JSX.Element {
  const { user, client, refreshUser } = useAuth();
  const { t, locale } = useI18n();
  const [shown, setShown] = useState<LessonLang | null>(user?.lessonLang ?? null);
  const [failed, setFailed] = useState<string | null>(null);
  useOfflineLine(failed);
  const change = (next: LessonLang): void => {
    const before = shown;
    setShown(next);
    setFailed(null);
    void client.patch('/me', { lessonLocale: next }).then(async (res) => {
      if (res.ok) await refreshUser();
      else {
        setShown(before);
        setFailed(describeError(res.error, t));
      }
    });
  };
  return (
    <SettingsSection first footer={failed ?? (shown ? t('lessonLang.saved', { language: lessonLangName(shown) }) : t('lessonLang.help'))}>
      <SettingsChoice<LessonLang> label={t('lessonLang.title')} options={offeredLessonLangs(locale, shown)} value={shown} labelOf={lessonLangName} onChange={change} />
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingBottom: spacing.lg },
  lead: { fontSize: typography.sizes.text, lineHeight: 23 },
  row: {
    minHeight: MIN_TOUCH_TARGET + 4,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.sm,
  },
  name: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  ltr: { writingDirection: 'ltr' },
  rtl: { writingDirection: 'rtl' },
  tick: { width: 20 },
});
