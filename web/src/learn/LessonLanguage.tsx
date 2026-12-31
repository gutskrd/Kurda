/**
 * The language a learner's Kurmancî lessons explain themselves in (shared lesson-langs.ts): the choice in Settings, and
 * the one calm question before a first lesson when the app is in Kurmancî and none is chosen yet. Each language is
 * written in itself, since people look for theirs by its own name, with the device's language picked to start with.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { lessonLangDir, lessonLangFromTags, lessonLangName, offeredLessonLangs, type LessonLang } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { useI18n, useT } from '../i18n/I18nProvider';
import { forgetAnswers } from '../lib/apiMemory';
import { useOptimistic } from '../lib/optimistic';
import { SettingsChoices, searchable, type SettingsChoice } from '../settings/SettingsList';
import { LessonPlaceholder } from './LessonPlaceholder';

/** A language's name in the interface's language, where the browser knows it, to sit under its own name. */
function nameIn(locale: string, code: string): string | null {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}

/** The lesson languages as choices, `current` always among them: own name first, set its own way, with the interface's name for it beneath. */
export function useLessonLangChoices(current?: LessonLang | null): readonly SettingsChoice<LessonLang>[] {
  const { locale } = useI18n();
  return useMemo(
    () =>
      offeredLessonLangs(locale, current).map((code) => {
        const own = lessonLangName(code);
        const here = nameIn(locale, code);
        return { value: code, title: own, lang: code, dir: lessonLangDir(code), subtitle: here && searchable(here) !== searchable(own) ? here : undefined };
      }),
    [locale, current],
  );
}

/** The browser's languages, first that lessons come in, for the question to start on. */
export function browserLessonLang(): LessonLang {
  const tags = typeof navigator === 'undefined' ? [] : [...(navigator.languages ?? []), navigator.language];
  return lessonLangFromTags(tags);
}

/**
 * The Settings page: applied at once and saved to the account in the background, as the interface language is, so it
 * follows the learner to every device. Lessons opened from now on come in it.
 */
export function LessonLanguageSetting({ current }: { current: LessonLang | null | undefined }): React.JSX.Element {
  const { client, refreshUser } = useAuth();
  const t = useT();
  const options = useLessonLangChoices(current);
  const [chosen, want] = useOptimistic<LessonLang | null>(current ?? null, (next) => client.request('PATCH', '/me', { body: { lessonLocale: next } }), {
    // so /me and the question before a first lesson know it, and no map or title held from before shows the old language
    onSaved: () => {
      forgetAnswers();
      void refreshUser();
    },
  });
  return (
    <>
      <p className="settings-page-intro">{t('lessonLang.help')}</p>
      <SettingsChoices name="lesson-language" label={t('lessonLang.title')} value={chosen} options={options} onChange={want} />
      {chosen && (
        <p className="settings-page-note" role="status">
          {t('lessonLang.saved', { language: lessonLangName(chosen) })}
        </p>
      )}
    </>
  );
}

/** Whether a learner must be asked first: the app in Kurmancî, which no lesson explains itself in, and no choice made. */
export function asksForLessonLang(user: { locale?: string | null; lessonLang?: LessonLang | null } | null, interfaceLocale: string): boolean {
  if (!user || user.lessonLang) return false;
  return (user.locale ?? interfaceLocale) === 'ku';
}

/**
 * Asks once, before a lesson opens, which language should explain Kurmancî, when the app is in Kurmancî and nothing is
 * chosen; otherwise the lesson opens at once. Closing the question goes back the way the learner came. A user read at
 * sign-in does not carry the choice, so the account is read first when it might have one.
 */
export function LessonLanguageGate({ exitTo, children }: { exitTo: string; children: React.ReactNode }): React.JSX.Element {
  const { status, user, client, refreshUser } = useAuth();
  const { locale } = useI18n();
  const t = useT();
  const navigate = useNavigate();
  const ask = asksForLessonLang(user, locale);
  // null until the account says whether it has a choice, when what is held does not
  const [read, setRead] = useState(!ask || user?.lessonLang === null);
  const [chosen, setChosen] = useState<LessonLang>(browserLessonLang);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const options = useLessonLangChoices();

  useEffect(() => {
    if (read) return;
    void refreshUser().finally(() => setRead(true));
  }, [read, refreshUser]);

  // the account is still being read: the lesson waits, so it is never fetched before the question is asked
  if (status === 'restoring') return <LessonPlaceholder label={t('lesson.loading')} exitTo={exitTo} />;
  if (!ask) return <>{children}</>;
  if (!read) return <LessonPlaceholder label={t('lesson.loading')} exitTo={exitTo} />;

  async function start(): Promise<void> {
    setBusy(true);
    setFailed(false);
    const res = await client.request('PATCH', '/me', { body: { lessonLocale: chosen } });
    if (res.ok) {
      forgetAnswers();
      await refreshUser();
    } else {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <>
      <LessonPlaceholder label={t('lessonLang.ask.title')} exitTo={exitTo} />
      <Sheet open onClose={() => navigate(exitTo)} label={t('lessonLang.ask.title')} className="lesson-lang-sheet">
        <h2 className="lesson-lang-title">{t('lessonLang.ask.title')}</h2>
        <p className="lesson-lang-body">{t('lessonLang.ask.body')}</p>
        <SettingsChoices name="lesson-language-first" label={t('lessonLang.title')} value={chosen} options={options} onChange={setChosen} disabled={busy} />
        {failed && (
          <p className="lesson-lang-error" role="alert">
            {t('language.failed')}
          </p>
        )}
        <Button block size="lg" onClick={() => void start()} disabled={busy}>
          {t('lessonLang.ask.start')}
        </Button>
      </Sheet>
    </>
  );
}
