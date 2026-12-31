import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { ClipSpeaker } from '../characters/ClipSpeaker';
import type { SpokenClip } from '../characters/clips';
import { describeError } from '../lib/api';
import { useOptimistic } from '../lib/optimistic';
import { saveWord, saveWordError, unsaveWord } from './save';
import { play } from '../lib/sound';
import { useT } from '../i18n/I18nProvider';
import { posName } from './pos';
import { ErrorState } from '../components/states';
import { BookmarkIcon, WaveformIcon } from '../components/icons';
import type { Entry } from './types';
import { EntrySkeleton } from '../components/skeletons';
import { dialectName } from '../learn/map';

/**
 * One dictionary entry: its senses and examples, pronunciations and cross-references. A pronunciation an editor gave a
 * character shows that character speaking as it plays, through the app's single player. Bookmarking is optimistic:
 * if the write fails the star goes back and says why.
 */
export function EntryView({
  entryId,
  onOpenEntry,
  onSavedChange,
}: {
  entryId: string;
  onOpenEntry: (id: string) => void;
  onSavedChange?: (entryId: string, saved: boolean) => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const t = useT();
  const [entry, setEntry] = useState<Entry | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The character of each pronunciation that has one, by URL; kept while only the bookmark changes.
  const audio = entry?.audio;
  const headword = entry?.headword;
  const spoken = useMemo(() => {
    const out = new Map<string, SpokenClip>();
    for (const a of audio ?? []) {
      if (a.speaker) out.set(a.url, { src: a.url, voice: { speaker: a.speaker, ...(a.lipsync ? { lipsync: a.lipsync } : {}) }, text: headword });
    }
    return out;
  }, [audio, headword]);

  const load = useCallback(() => {
    setError(null);
    void client.get<Entry>(`/dictionary/entries/${entryId}`).then((res) => {
      if (res.ok) setEntry(res.data);
      else setError(describeError(res.error, t));
    });
  }, [client, entryId, t]);

  useEffect(load, [load]);

  // Filled at once; quick presses end in the last, and a refusal reverts with the reason (a full vocabulary names its limit).
  const [saved, wantSaved] = useOptimistic(entry?.saved === true, (on) => (on ? saveWord(client, entryId) : unsaveWord(client, entryId)), {
    onSaved: (_, on) => onSavedChange?.(entryId, on),
    onFailed: (refusal) => setError(saveWordError(refusal, t)),
  });

  const toggleSave = (): void => {
    if (!entry) return;
    setError(null);
    wantSaved((on) => !on);
  };

  if (error && !entry) return <ErrorState message={error} onRetry={load} />;
  if (!entry) return <EntrySkeleton />;

  return (
    <article className="dict-entry">
      <header className="dict-entry-head">
        <div>
          <h2 className="dict-headword">{entry.headword}</h2>
          <span className="badge">{dialectName(t, entry.dialect)}</span>
        </div>
        <div className="dict-entry-actions">
          {entry.audio.map((a) => {
            const button = (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => play(a.url)} aria-label={t('dictionary.playPronunciation')}>
                <WaveformIcon size={16} />
              </button>
            );
            const clip = spoken.get(a.url);
            if (!clip) return <Fragment key={a.url}>{button}</Fragment>;
            return (
              <span key={a.url} className="dict-voice">
                <ClipSpeaker clips={[clip]} decorative className="speaker-tile dict-voice-face" />
                {button}
              </span>
            );
          })}
          <button
            type="button"
            className={`btn btn-ghost btn-sm dict-save${saved ? ' is-on' : ''}`}
            onClick={toggleSave}
            aria-pressed={saved}
            aria-label={saved ? t('dictionary.removeBookmark') : t('dictionary.bookmark')}
          >
            {/* A saved word's bookmark is filled in yellow, as a saved post's is. */}
            <BookmarkIcon size={16} weight={saved ? 'fill' : 'regular'} className={saved ? 'saved-mark' : undefined} />
            <span>{saved ? t('dictionary.savedWord') : t('dictionary.saveWord')}</span>
          </button>
        </div>
      </header>

      {error ? <p className="msg msg-error" role="status">{error}</p> : null}

      <ol className="dict-senses">
        {entry.senses.map((s) => (
          <li key={s.id} className="dict-sense">
            {posName(t, s.pos) && <span className="dict-pos">{posName(t, s.pos)}</span>}
            {/* English first when there is one; a word defined only in Kurdish shows that definition here instead. */}
            <p className="dict-def" dir="auto">{s.definitionEn ?? s.definitionKu}</p>
            {s.definitionEn && s.definitionKu ? <p className="dict-def-ku" dir="auto">{s.definitionKu}</p> : null}
            {s.examples.length > 0 ? (
              <ul className="dict-examples">
                {s.examples.map((e, i) => (
                  <li key={i}>
                    <span className="dict-example-ku" dir="auto">{e.textKu}</span>
                    {e.textEn ? <span className="dict-example-en" dir="auto">{e.textEn}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>

      {entry.xrefs.length > 0 ? (
        <section className="dict-xrefs">
          <h3 className="dict-xrefs-title">{t('dictionary.related')}</h3>
          <div className="dict-xref-row">
            {entry.xrefs.map((x) => (
              <button key={x.entryId} type="button" className="btn btn-ghost btn-sm" onClick={() => onOpenEntry(x.entryId)}>
                {x.headword}
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}
