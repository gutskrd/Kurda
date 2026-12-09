/** The grammar notes behind a unit or one skill on the course path, in a sheet. */
import { useEffect, useEffectEvent, useState } from 'react';
import type { LessonLang } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Sheet } from '../components/Sheet';
import { useT } from '../i18n/I18nProvider';
import { describeError } from '../lib/api';
import { GrammarNote } from './GrammarNote';
import type { SkillNode } from './types';

/** A unit's grammar notes (its guide), or one skill's, in a sheet; each note is fetched the first time it is shown. */
export function GuideSheet({ guide, onClose }: { guide: { skills: SkillNode[]; label: string } | null; onClose: () => void }): React.JSX.Element {
  const t = useT();
  const { client } = useAuth();
  const [notes, setNotes] = useState<Record<string, { md: string; lang?: LessonLang } | { error: string }>>({});

  // A fetched note is kept: the notes are read when a guide opens, not followed, so only a new guide asks again.
  const fetched = useEffectEvent((skillId: string): boolean => {
    const have = notes[skillId];
    return Boolean(have && 'md' in have);
  });
  useEffect(() => {
    if (!guide) return;
    let live = true;
    for (const skill of guide.skills) {
      if (fetched(skill.skillId)) continue;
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
    <Sheet open={guide !== null} onClose={onClose} label={guide?.label ?? ''} className="lp-guide">
      <h2 className="lp-guide-title">{guide?.label}</h2>
      {guide?.skills.map((skill) => {
        const note = notes[skill.skillId];
        return (
          <section key={skill.skillId} className="lp-guide-skill" aria-label={skill.title}>
            {guide.skills.length > 1 && <h3 className="lp-guide-skill-title">{skill.title}</h3>}
            {!note ? (
              <p className="muted" role="status">
                {t('common.loading')}
              </p>
            ) : 'error' in note ? (
              <p className="msg msg-error">{note.error}</p>
            ) : (
              <GrammarNote source={note.md} lang={note.lang} kurdish={note.lang ? { lang: 'ku', dir: 'ltr' } : undefined} headingLevel={guide.skills.length > 1 ? 4 : 3} />
            )}
          </section>
        );
      })}
    </Sheet>
  );
}
