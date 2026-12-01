import { useEffect, useRef, useState } from 'react';
import { CHARACTER_NAMES, DEFAULT_CHARACTER, type DictionaryAudioAdminPage, type SpeakerId, type UnvoicedRecording, type UnvoicedRecordings } from '@kurda/shared';
import { api } from '../api';
import { batchControl, chainSources, listSource, pagedSource, runBatch, type BatchControl, type BatchSource } from '../batch';
import type { Listing } from '../lessonAudio';
import { scriptOf } from '../lessonAudio';
import { Button, Checkbox, ErrorState, Note, Section, Select, Table, errorLine, useCountdown, useDialogs, useLoad, type Column } from '../ui';
import { SpeakerPicker } from '../ui/SpeakerPicker';
import { useToast } from '../ui/Toast';
import { patchVoice, rememberedSpeaker } from '../voice';
import { UnvoicedRow } from './UnvoicedList';
import {
  KIND_NAMES,
  countByKind,
  dictionaryPage,
  failureLine,
  fromAlphabet,
  fromDictionary,
  fromLessons,
  needsSpeaker,
  needsTimeline,
  ofKind,
  retryAfterMs,
  timelineFromFile,
  type AlphabetRecording,
  type DictionaryFilter,
  type KindCounts,
  type KindFilter,
  type VoiceRecording,
} from '../voiceBatch';

type JobName = 'speaker' | 'timelines';

interface Failure {
  recording: VoiceRecording;
  message: string;
}

interface Job {
  name: JobName;
  status: 'running' | 'paused' | 'stopping' | 'done' | 'cancelled';
  total: number;
  /** Settled, saved or failed. */
  done: number;
  saved: number;
  failures: Failure[];
  /** Waiting until then (Date.now() ms) because the server asked to slow down. */
  holdUntil: number | null;
  /** The dictionary's list could not be read on: the job did what it had. */
  problem: string | null;
}

type Work = (r: VoiceRecording, signal: AbortSignal) => Promise<void>;

type DictionaryCounts = DictionaryAudioAdminPage['counts'];

interface Loaded {
  /** Lesson, story and alphabet recordings, read whole. */
  listed: VoiceRecording[];
  /** The dictionary's, which are only counted here and read a page at a time by a job. */
  dictionary: DictionaryCounts;
  /** The lesson and alphabet recordings with no character, each with who recorded it and a suggested one. */
  unvoiced: UnvoicedRecording[];
}

const KIND_OPTIONS: ReadonlyArray<{ value: KindFilter; label: string }> = [
  { value: 'all', label: 'Every kind' },
  { value: 'lesson', label: KIND_NAMES.lesson },
  { value: 'alphabet', label: KIND_NAMES.alphabet },
  { value: 'dictionary', label: KIND_NAMES.dictionary },
];

const idOf = (r: VoiceRecording): string => `${r.kind}:${r.key}`;

async function loadRecordings(): Promise<Loaded> {
  const [lessons, letters, dictionary, unvoiced] = await Promise.all([
    api<Listing>('/admin/lesson-audio'),
    api<{ recordings: AlphabetRecording[] }>('/admin/alphabet/audio'),
    dictionaryPage({}, null, { limit: 1 }),
    api<UnvoicedRecordings>('/admin/audio/unvoiced'),
  ]);
  return {
    listed: [...fromLessons(lessons.items), ...fromAlphabet(letters.recordings)],
    dictionary: dictionary.counts,
    unvoiced: unvoiced.items,
  };
}

/** A recording without a character as a job works through it. */
const asRecording = (u: UnvoicedRecording): VoiceRecording => ({
  kind: u.kind,
  key: u.key,
  text: u.text,
  url: u.url,
  durationMs: u.durationMs,
  speaker: null,
  hasLipsync: false,
});

/** The dictionary's pronunciations that match `filter`, read a page at a time as the job gets to them. */
function dictionarySource(filter: DictionaryFilter, keep: (r: VoiceRecording) => boolean, signal: AbortSignal): BatchSource<VoiceRecording> {
  return pagedSource(async (cursor) => {
    const page = await dictionaryPage(filter, cursor, { signal });
    // The server filtered them; this only makes sure nothing else is touched.
    return { items: page.items.map(fromDictionary).filter(keep), nextCursor: page.nextCursor };
  });
}

const COLUMNS: ReadonlyArray<Column<KindCounts>> = [
  { key: 'kind', header: 'Kind', cell: (c) => <strong>{KIND_NAMES[c.kind]}</strong>, card: 'title' },
  { key: 'recorded', header: 'Recorded', cell: (c) => c.recorded, align: 'end' },
  { key: 'noSpeaker', header: 'No character', cell: (c) => c.noSpeaker, align: 'end' },
  { key: 'noTimeline', header: 'No mouth timeline', cell: (c) => c.noTimeline, align: 'end' },
];

/**
 * The studio's Characters side: who is shown saying recordings and their mouth timelines. Each lesson and alphabet
 * recording without a character is listed to be heard and settled, with who recorded it and the character it most
 * likely is; the dictionary's, whose recorders were never kept, are given one together. Missing timelines are made in
 * bulk, decoding each file in the browser as for a new take. Jobs run two at a time, can pause and cancel, set failures
 * aside, and wait when the server asks; an existing timeline is replaced only on request.
 */
export function Characters(): React.JSX.Element {
  const list = useLoad(loadRecordings, []);
  const loaded = list.data;
  const toast = useToast();
  const dialogs = useDialogs();
  // The editor's choice for each listed recording, where it differs from what is suggested.
  const [choices, setChoices] = useState<Record<string, SpeakerId>>({});
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [who, setWho] = useState<SpeakerId>(() => rememberedSpeaker() ?? DEFAULT_CHARACTER);
  const [timelineKinds, setTimelineKinds] = useState<KindFilter>('all');
  const [remake, setRemake] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const control = useRef<BatchControl | null>(null);
  const work = useRef<Work | null>(null);

  // Leaving the page stops the job: nothing is left running where no one can see it.
  useEffect(() => () => control.current?.cancel(), []);

  const busy = job !== null && (job.status === 'running' || job.status === 'paused' || job.status === 'stopping');
  const dict = loaded?.dictionary;
  const unvoiced = loaded?.unvoiced ?? [];
  const choiceOf = (u: UnvoicedRecording): SpeakerId | null => choices[idOf(asRecording(u))] ?? u.suggestion?.speaker ?? null;
  const chosen = unvoiced.filter((u) => choiceOf(u) !== null);
  const suggested = unvoiced.filter((u) => u.suggestion !== null).length;
  const dictToGive = dict?.noSpeaker ?? 0;
  const toTime = loaded?.listed.filter((r) => needsTimeline(r, timelineKinds, remake)) ?? [];
  const dictToTime = dict && ofKind('dictionary', timelineKinds) ? (remake ? dict.total - dict.noSpeaker : dict.speakerNoTimeline) : 0;
  const timeCount = toTime.length + dictToTime;

  /** After one is saved: the list, or the dictionary's counts, as they are now. */
  const update = (r: VoiceRecording, change: Partial<VoiceRecording>): void =>
    list.setData((all) => {
      if (!all) return all!;
      if (r.kind !== 'dictionary') {
        const listed = all.listed.map((x) => (idOf(x) === idOf(r) ? { ...x, ...change } : x));
        // one given a character leaves the list of those to settle
        const settled = change.speaker !== undefined && change.speaker !== null;
        return { ...all, listed, unvoiced: settled ? all.unvoiced.filter((u) => idOf(asRecording(u)) !== idOf(r)) : all.unvoiced };
      }
      const c = { ...all.dictionary };
      if (change.speaker !== undefined && r.speaker === null && change.speaker !== null) {
        c.noSpeaker -= 1;
        if (!r.hasLipsync) c.speakerNoTimeline += 1;
      }
      if (change.hasLipsync && !r.hasLipsync && r.speaker !== null) c.speakerNoTimeline -= 1;
      return { ...all, dictionary: c };
    });

  /** Start a job over what `from` gives (passed the job's signal, so a cancel stops a page being read). */
  const run = async (name: JobName, from: (signal: AbortSignal) => BatchSource<VoiceRecording>, total: number, how: Work, keep: Failure[] = []): Promise<void> => {
    const ctl = batchControl();
    const source = from(ctl.signal);
    control.current = ctl;
    work.current = how;
    setJob({ name, status: 'running', total, done: 0, saved: 0, failures: keep, holdUntil: null, problem: null });
    const mine = (): boolean => control.current === ctl;
    await runBatch(source, how, {
      control: ctl,
      concurrency: 2,
      retryAfter: retryAfterMs,
      onHold: (until) => mine() && setJob((j) => j && { ...j, holdUntil: until }),
      onSourceError: (err) =>
        mine() &&
        setJob(
          (j) =>
            j && {
              ...j,
              problem: `The dictionary’s pronunciations could not be read on, so the job stopped there. ${errorLine(err)} Start it again to carry on.`,
            },
        ),
      onOutcome: (o) => {
        if (!mine()) return;
        setJob(
          (j) =>
            j && {
              ...j,
              done: j.done + 1,
              saved: j.saved + (o.ok ? 1 : 0),
              failures: o.ok ? j.failures : [...j.failures, { recording: o.item, message: failureLine(o.error) }],
            },
        );
      },
    });
    if (mine()) setJob((j) => j && { ...j, status: ctl.cancelled ? 'cancelled' : 'done', holdUntil: null });
  };

  /** Saves one listed recording's chosen character. */
  const saveOne = async (u: UnvoicedRecording): Promise<void> => {
    const speaker = choiceOf(u);
    if (!speaker) return;
    const r = asRecording(u);
    setSaving((s) => new Set(s).add(idOf(r)));
    try {
      await patchVoice(r.kind, r.key, { speaker });
      update(r, { speaker });
    } catch (err) {
      toast.error(`Who says “${u.text}” was not saved. ${errorLine(err)}`);
    } finally {
      setSaving((s) => {
        const next = new Set(s);
        next.delete(idOf(r));
        return next;
      });
    }
  };

  /** Saves every listed recording that has a character chosen, each as chosen. */
  const saveChosen = (): void => {
    const picks = new Map(chosen.map((u) => [idOf(asRecording(u)), choiceOf(u)!]));
    const items = chosen.map(asRecording);
    void run('speaker', () => listSource(items), items.length, async (r) => {
      const speaker = picks.get(idOf(r))!;
      await patchVoice(r.kind, r.key, { speaker });
      update(r, { speaker });
    });
  };

  /** The dictionary's pronunciations with no character, all given the one chosen: who recorded them was never kept. */
  const giveDictionary = async (): Promise<void> => {
    const speaker = who;
    const many = `${dictToGive} ${dictToGive === 1 ? 'pronunciation' : 'pronunciations'}`;
    const yes = await dialogs.confirm({
      title: `Give ${many} to ${CHARACTER_NAMES[speaker]}?`,
      body: `${CHARACTER_NAMES[speaker]} is shown saying every dictionary word that has no character yet. One can be changed later on Dictionary voices.`,
      confirmLabel: `Give to ${CHARACTER_NAMES[speaker]}`,
    });
    if (!yes) return;
    void run(
      'speaker',
      (signal) => dictionarySource({ speaker: 'none' }, (r) => needsSpeaker(r, 'dictionary'), signal),
      dictToGive,
      async (r) => {
        await patchVoice(r.kind, r.key, { speaker });
        update(r, { speaker });
      },
    );
  };

  const makeTimelines = (): void => {
    const kinds = timelineKinds;
    const again = remake;
    const listed = toTime;
    const filter: DictionaryFilter = again ? { speaker: 'any' } : { speaker: 'any', lipsync: 'missing' };
    const from = (signal: AbortSignal): BatchSource<VoiceRecording> =>
      ofKind('dictionary', kinds)
        ? chainSources(listSource(listed), dictionarySource(filter, (r) => needsTimeline(r, kinds, again), signal))
        : listSource(listed);
    void run('timelines', from, timeCount, async (r, stop) => {
      const lipsync = await timelineFromFile(r, stop);
      await patchVoice(r.kind, r.key, { lipsync });
      update(r, { hasLipsync: true });
    });
  };

  const retry = (failures: Failure[]): void => {
    if (!job || !work.current) return;
    // As the list has them now, not as they were when they failed.
    const current = new Map((loaded?.listed ?? []).map((r) => [idOf(r), r]));
    const again = new Set(failures.map((f) => idOf(f.recording)));
    const items = failures.map((f) => current.get(idOf(f.recording)) ?? f.recording);
    void run(job.name, () => listSource(items), items.length, work.current, job.failures.filter((f) => !again.has(idOf(f.recording))));
  };

  const pause = (): void => {
    control.current?.pause();
    setJob((j) => j && { ...j, status: 'paused' });
  };
  const resume = (): void => {
    control.current?.resume();
    setJob((j) => j && { ...j, status: 'running' });
  };
  const cancel = (): void => {
    control.current?.cancel();
    setJob((j) => j && { ...j, status: 'stopping' });
  };

  if (list.error && !loaded) return <ErrorState error={list.error} onRetry={() => void list.reload()} what="the recordings" />;

  const panel = (name: JobName): React.JSX.Element | null =>
    job?.name === name ? <JobPanel job={job} onPause={pause} onResume={resume} onCancel={cancel} onRetry={retry} /> : null;

  return (
    <div className="vc">
      <Section
        flush
        title="Recordings"
        description="Who is shown saying each recording, and whether the character has a mouth timeline to move with. A recording without a character shows no one; one without a timeline moves the mouth by its words alone."
      >
        <Table
          caption="Recordings by kind"
          columns={COLUMNS}
          rows={loaded ? countByKind(loaded.listed, loaded.dictionary) : null}
          rowKey={(c) => c.kind}
          loading={list.loading && !loaded}
          error={list.error}
          onRetry={() => void list.reload()}
        />
      </Section>

      <Section
        title="Recordings without a character"
        description="Listen to each one and choose who says it. Where the person who recorded it is linked to a character on Record by person, or says nearly all their other recordings as one, that character is already chosen; check it, then save. Nothing changes until you save."
      >
        {!loaded ? null : unvoiced.length === 0 ? (
          <Note tone="ok">Every lesson and alphabet recording has a character.</Note>
        ) : (
          <>
            <div className="vc-bar">
              <p className="subtle">
                {unvoiced.length} {unvoiced.length === 1 ? 'recording' : 'recordings'} · {suggested} with a suggested character
                {unvoiced.length - suggested > 0 && ` · ${unvoiced.length - suggested} to choose by ear`}
              </p>
              <div className="vc-go">
                <Button variant="primary" onClick={saveChosen} disabled={busy || chosen.length === 0}>
                  {chosen.length === 0 ? 'Choose a character to save' : `Save ${chosen.length} chosen`}
                </Button>
              </div>
            </div>
            <ul className="vc-rows" aria-label="Recordings without a character">
              {unvoiced.map((u) => {
                const id = idOf(asRecording(u));
                return (
                  <UnvoicedRow
                    key={id}
                    recording={u}
                    choice={choiceOf(u)}
                    onChoose={(speaker) => setChoices((c) => ({ ...c, [id]: speaker }))}
                    onSave={() => void saveOne(u)}
                    saving={saving.has(id)}
                    disabled={busy}
                  />
                );
              })}
            </ul>
          </>
        )}
        {dictToGive > 0 && (
          <div className="vc-form vc-dict">
            <p>
              {dictToGive} dictionary {dictToGive === 1 ? 'pronunciation has' : 'pronunciations have'} no character. Who recorded them was never kept,
              so they are given one together; listen to a few on Dictionary voices first.
            </p>
            <SpeakerPicker label="Character" value={who} onChange={(s) => s && setWho(s)} none={false} disabled={busy} />
            <div className="vc-go">
              <Button onClick={() => void giveDictionary()} disabled={busy}>
                {`Give ${dictToGive} ${dictToGive === 1 ? 'pronunciation' : 'pronunciations'} to ${CHARACTER_NAMES[who]}`}
              </Button>
            </div>
          </div>
        )}
        {panel('speaker')}
      </Section>

      <Section
        title="Make mouth timelines"
        description="For recordings with a character that were made, or given one, without a timeline. Each file is read through the server and decoded in this browser, then its timeline is saved with it: keep this page open until it finishes."
      >
        <div className="vc-form">
          <Select
            label="Which recordings"
            value={timelineKinds}
            onChange={(e) => setTimelineKinds(e.target.value as KindFilter)}
            options={KIND_OPTIONS}
            disabled={busy}
          />
          <Checkbox
            label="Remake existing timelines"
            hint="Off, only recordings without a timeline get one. On, every recording with a character gets a new one, replacing what it has."
            checked={remake}
            onChange={setRemake}
            disabled={busy}
          />
          <div className="vc-go">
            <Button variant="primary" onClick={makeTimelines} disabled={busy || !loaded || timeCount === 0}>
              {!loaded
                ? 'Make timelines'
                : timeCount === 0
                  ? 'Every recording here has a timeline'
                  : `Make ${timeCount} ${timeCount === 1 ? 'timeline' : 'timelines'}`}
            </Button>
          </div>
        </div>
        {panel('timelines')}
      </Section>
    </div>
  );
}

const DOING: Record<JobName, string> = { speaker: 'Giving recordings a character', timelines: 'Making timelines' };

function JobPanel({
  job,
  onPause,
  onResume,
  onCancel,
  onRetry,
}: {
  job: Job;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onRetry: (failures: Failure[]) => void;
}): React.JSX.Element {
  const waitLeft = useCountdown(job.holdUntil);
  const failed = job.failures.length;
  const running = job.status === 'running' || job.status === 'paused' || job.status === 'stopping';
  const waiting = job.status === 'running' && job.holdUntil !== null;
  // The counts were taken when the page loaded; the job may find a few more.
  const total = Math.max(job.total, job.done);
  const saved = `${job.saved} saved${failed ? `, ${failed} failed` : ''}`;
  const status =
    job.status === 'running'
      ? waiting
        ? 'Waiting: the server asked to slow down'
        : DOING[job.name]
      : job.status === 'paused'
        ? 'Paused'
        : job.status === 'stopping'
          ? 'Cancelling…'
          : job.status === 'cancelled'
            ? `Cancelled: ${saved}`
            : `Finished: ${saved}`;
  return (
    <div className="vc-job">
      <div className="vc-job-head">
        <div className="vc-job-text">
          <strong role="status">{status}</strong>
          <span className="subtle">
            {waiting && `carrying on in ${waitLeft} s · `}
            {job.done} of {total}
          </span>
        </div>
        {running && (
          <div className="vc-job-actions">
            {job.status === 'paused' ? (
              <Button icon="play" onClick={onResume}>
                Resume
              </Button>
            ) : (
              <Button icon="pause" onClick={onPause} disabled={job.status === 'stopping'}>
                Pause
              </Button>
            )}
            <Button variant="danger" icon="close" onClick={onCancel} disabled={job.status === 'stopping'}>
              Cancel
            </Button>
          </div>
        )}
      </div>
      <div className="progress" role="progressbar" aria-label={DOING[job.name]} aria-valuemin={0} aria-valuemax={total} aria-valuenow={job.done}>
        <div className="progress-bar" style={{ width: `${total ? (job.done / total) * 100 : 100}%` }} />
      </div>
      {job.problem && <Note tone="bad">{job.problem}</Note>}
      {failed > 0 && (
        <div className="vc-fails">
          <div className="vc-fails-head">
            <strong>
              {failed} {failed === 1 ? 'recording' : 'recordings'} failed
            </strong>
            <Button icon="refresh" onClick={() => onRetry(job.failures)} disabled={running}>
              Retry all
            </Button>
          </div>
          <ul className="vc-fail-list">
            {job.failures.map((f) => {
              const script = scriptOf(f.recording.text);
              return (
                <li key={idOf(f.recording)} className="vc-fail">
                  <div className="vc-fail-text">
                    <span className="vc-fail-what" lang={script.lang} dir={script.dir}>
                      {f.recording.text}
                    </span>
                    <span className="subtle"> · {KIND_NAMES[f.recording.kind]}</span>
                    <div className="field-error">{f.message}</div>
                  </div>
                  <Button onClick={() => onRetry([f])} disabled={running} aria-label={`Retry “${f.recording.text}”`}>
                    Retry
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
