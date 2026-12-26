import { useMemo, useState } from 'react';
import { foldForSearch } from '@kurda/shared';
import { api, ApiError } from '../api';
import { Badge, Banner, Button, Checkbox, Drawer, FieldRow, FilterFold, FormActions, Icon, Section, Select, Switch, Table, Textarea, TextInput, errorLine, useDialogs, useLoad, useToast, type Column } from '../ui';

type Language = 'kmr' | 'ckb';
type Source = 'story' | 'lesson' | 'proverb' | 'riddle';

/** A character nobody could type in a text, as the API reports it after a save. */
export interface Untypeable {
  char: string;
  /** "U+00E9": a character that looks like another can be told apart. */
  codePoint: string;
  count: number;
}

export interface RaceText {
  id: string;
  title: string;
  body: string;
  language: Language;
  difficulty: number;
  active: boolean;
  /** Absent from an older API; the screen treats that as nothing to warn about. */
  untypeable?: Untypeable[];
  /** What a built-in text was drawn from; null (or absent, from an older API) for one written here. */
  source?: Source | null;
  sourceKey?: string | null;
  /** When someone here last saved or switched it; a built-in text with none is as Hevalo's content gives it. */
  curatedAt?: string | null;
}

type Draft = Pick<RaceText, 'title' | 'body' | 'language' | 'difficulty' | 'active'>;

const BLANK: Draft = { title: '', body: '', language: 'kmr', difficulty: 1, active: true };

const LENGTH_LABEL: Record<number, string> = { 1: 'Short', 2: 'Medium', 3: 'Long' };
const LANGUAGE_LABEL: Record<Language, string> = { kmr: 'Kurmancî', ckb: 'Soranî' };
const SOURCE_LABEL: Record<Source, string> = { story: 'Story', lesson: 'Lesson', proverb: 'Proverb', riddle: 'Riddle' };
const PAGE = 50;

/** Where a text came from, in a word: a built-in one's source, or "Written here". */
export function originLabel(t: Pick<RaceText, 'source'>): string {
  return t.source ? SOURCE_LABEL[t.source] : 'Written here';
}

/** The bounds the API holds a text to, after it normalises it (race-service). */
export const MIN_CHARS = 20;
export const MAX_CHARS = 2000;

/** Roughly what a racer will see, before they see it. */
export function stats(body: string): { chars: number; words: number } {
  const trimmed = body.trim();
  return {
    chars: [...trimmed].length,
    words: trimmed ? trimmed.split(/\s+/).length : 0,
  };
}

/** "é (U+00E9) ×2, ſ (U+017F)" — the characters, with their code points to tell look-alikes apart. */
export function untypeableList(chars: Untypeable[]): string {
  return chars.map((c) => `${c.char} (${c.codePoint})${c.count > 1 ? ` ×${c.count}` : ''}`).join(', ');
}

/**
 * The texts a typing race draws from at random, by length and variety: the built-in ones cut from Hevalo's stories,
 * lessons, proverbs and riddles, and the ones written here. Switching one off (Active) keeps it out of play; a built-in
 * text can only be switched off, and an import never undoes that or an edit. The API saves a text as a keyboard types it
 * and names characters nobody could type even so (é in a Kurmancî text), which the page says after a save and marks.
 */
export function RaceTexts(): React.JSX.Element {
  const toast = useToast();
  const dialogs = useDialogs();
  const texts = useLoad(() => api<{ texts: RaceText[] }>('/admin/race/texts').then((r) => r.texts), []);
  const [editing, setEditing] = useState<RaceText | 'new' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [language, setLanguage] = useState<Language | 'all'>('all');
  const [length, setLength] = useState<'all' | '1' | '2' | '3'>('all');
  const [origin, setOrigin] = useState<Source | 'here' | 'all'>('all');
  const [state, setState] = useState<'all' | 'on' | 'off'>('all');
  const [page, setPage] = useState(0);
  const filtered = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(0);
  };

  async function toggle(t: RaceText): Promise<void> {
    setBusy(t.id);
    try {
      const body: Draft = { title: t.title, body: t.body, language: t.language, difficulty: t.difficulty, active: !t.active };
      await api<RaceText>(`/admin/race/texts/${t.id}`, { method: 'PUT', body });
      toast.success(t.active ? `“${t.title}” is out of races. Later updates leave it off.` : `“${t.title}” is back in races.`);
      await texts.reload();
    } catch (err) {
      toast.error(errorLine(err, 'race texts'));
    } finally {
      setBusy(null);
    }
  }

  async function remove(t: RaceText): Promise<void> {
    const yes = await dialogs.confirm({
      title: `Delete “${t.title}”?`,
      body: 'It is gone for good. Turning Active off instead takes it out of races and keeps it for later.',
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!yes) return;
    setBusy(t.id);
    try {
      await api(`/admin/race/texts/${t.id}`, { method: 'DELETE' });
      toast.success(`Deleted “${t.title}”.`);
      await texts.reload();
    } catch (err) {
      toast.error(errorLine(err, 'race texts'));
    } finally {
      setBusy(null);
    }
  }

  const list = texts.data ?? [];
  const active = list.filter((t) => t.active).length;
  const shown = useMemo(() => {
    if (!texts.data) return null;
    const words = foldForSearch(q).split(/\s+/).filter(Boolean);
    return texts.data.filter(
      (t) =>
        (language === 'all' || t.language === language) &&
        (length === 'all' || t.difficulty === Number(length)) &&
        (origin === 'all' || (origin === 'here' ? !t.source : t.source === origin)) &&
        (state === 'all' || t.active === (state === 'on')) &&
        words.every((w) => foldForSearch(`${t.title} ${t.body}`).includes(w)),
    );
  }, [texts.data, q, language, length, origin, state]);
  const total = shown?.length ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE));
  const at = Math.min(page, pageCount - 1);
  const rows = shown ? shown.slice(at * PAGE, (at + 1) * PAGE) : null;
  // A length with nothing active in a variety cannot be raced in it, and that is worth seeing.
  const coverage = (['kmr', 'ckb'] as const).flatMap((language) =>
    [1, 2, 3].map((difficulty) => ({
      language,
      difficulty,
      count: list.filter((t) => t.active && t.language === language && t.difficulty === difficulty).length,
    })),
  );

  const columns: Column<RaceText>[] = [
    {
      key: 'title',
      header: 'Text',
      card: 'title',
      sort: (a, b) => a.title.localeCompare(b.title),
      cell: (t) => (
        <>
          <strong lang={/[؀-ۿ]/.test(t.title) ? 'ckb' : 'ku'} dir="auto">
            {t.title}
          </strong>
          {!t.active && (
            <>
              {' '}
              <Badge>Off</Badge>
            </>
          )}
          {t.untypeable && t.untypeable.length > 0 && (
            <>
              {' '}
              <Badge tone="warn" title={untypeableList(t.untypeable)}>
                {t.untypeable.length === 1 ? '1 character can’t be typed' : `${t.untypeable.length} characters can’t be typed`}
              </Badge>
            </>
          )}
          <span className="cell-sub" lang={t.language === 'ckb' ? 'ckb' : 'ku'} dir="auto">
            {t.body.length > 90 ? `${t.body.slice(0, 90)}…` : t.body}
          </span>
        </>
      ),
    },
    {
      key: 'length',
      header: 'Length',
      sort: (a, b) => a.difficulty - b.difficulty,
      cell: (t) => LENGTH_LABEL[t.difficulty] ?? t.difficulty,
    },
    { key: 'language', header: 'Variety', sort: (a, b) => a.language.localeCompare(b.language), cell: (t) => LANGUAGE_LABEL[t.language] ?? t.language },
    {
      key: 'origin',
      header: 'From',
      sort: (a, b) => originLabel(a).localeCompare(originLabel(b)),
      cell: (t) => (
        <span className="badges">
          <Badge tone={t.source ? 'info' : 'neutral'}>{originLabel(t)}</Badge>
          {t.source && t.curatedAt && (
            <Badge title="Saved or switched here, so later updates leave it as it is.">Kept as set here</Badge>
          )}
        </span>
      ),
    },
    {
      key: 'size',
      header: 'Size',
      align: 'end',
      sort: (a, b) => stats(a.body).chars - stats(b.body).chars,
      cell: (t) => {
        const s = stats(t.body);
        return (
          <span className="subtle">
            {s.words} words · {s.chars} characters
          </span>
        );
      },
    },
  ];

  return (
    <div>
      <Section
        title="What can be raced"
        description="A race picks one active text at random from the variety and length the player chose, putting off the ones they had lately. Built-in texts come from the stories, lessons, proverbs and riddles and follow them on every release, unless switched off or edited here."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>
            New text
          </Button>
        }
      >
        <div className="badges">
          {coverage.map((c) => (
            <Badge key={`${c.language}-${c.difficulty}`} tone={c.count === 0 ? 'bad' : 'ok'}>
              {LANGUAGE_LABEL[c.language]}, {LENGTH_LABEL[c.difficulty]?.toLowerCase()}: {c.count}
            </Badge>
          ))}
        </div>
      </Section>

      <Section
        flush
        title={
          shown ? `Race texts · ${active.toLocaleString()} active of ${list.length.toLocaleString()}${total !== list.length ? ` · ${total.toLocaleString()} shown` : ''}` : 'Race texts'
        }
      >
        <div className="table-tools">
          <div className="search-box">
            <Icon name="search" size={18} />
            <input type="search" aria-label="Search race texts" placeholder="Search titles and texts" value={q} onChange={(e) => filtered(setQ)(e.target.value)} />
          </div>
          <FilterFold on={[language, length, origin, state].filter((v) => v !== 'all').length}>
            <div className="tool-row">
              <select aria-label="Filter by variety" value={language} onChange={(e) => filtered(setLanguage)(e.target.value as Language | 'all')}>
                <option value="all">Both varieties</option>
                {(Object.keys(LANGUAGE_LABEL) as Language[]).map((l) => (
                  <option key={l} value={l}>
                    {LANGUAGE_LABEL[l]}
                  </option>
                ))}
              </select>
              <select aria-label="Filter by length" value={length} onChange={(e) => filtered(setLength)(e.target.value as typeof length)}>
                <option value="all">Any length</option>
                {[1, 2, 3].map((d) => (
                  <option key={d} value={String(d)}>
                    {LENGTH_LABEL[d]}
                  </option>
                ))}
              </select>
              <select aria-label="Filter by where it came from" value={origin} onChange={(e) => filtered(setOrigin)(e.target.value as typeof origin)}>
                <option value="all">From anywhere</option>
                <option value="here">Written here</option>
                {(Object.keys(SOURCE_LABEL) as Source[]).map((k) => (
                  <option key={k} value={k}>
                    {SOURCE_LABEL[k]}
                  </option>
                ))}
              </select>
              <select aria-label="Filter by status" value={state} onChange={(e) => filtered(setState)(e.target.value as typeof state)}>
                <option value="all">On and off</option>
                <option value="on">On</option>
                <option value="off">Off</option>
              </select>
            </div>
          </FilterFold>
        </div>
        <Table
          caption="Race texts"
          columns={columns}
          rows={rows}
          rowKey={(t) => t.id}
          loading={texts.loading}
          error={texts.error}
          onRetry={() => void texts.reload()}
          what="race texts"
          empty={list.length > 0 ? 'No text matches these filters.' : 'No race texts yet. Add one to make the game playable.'}
          paging={{ page: at, pageCount, onPage: setPage, total, pageSize: PAGE }}
          actions={(t) =>
            t.source ? (
              // a built-in text would come back with the next update if deleted, so it is switched off instead
              <>
                <Button onClick={() => setEditing(t)}>Edit</Button>
                <Switch on={t.active} label={t.title} busy={busy === t.id} onToggle={() => void toggle(t)} />
              </>
            ) : (
              <>
                <Button onClick={() => setEditing(t)}>Edit</Button>
                <Button variant="danger" onClick={() => void remove(t)} disabled={busy === t.id}>
                  Delete
                </Button>
              </>
            )
          }
        />
      </Section>

      <TextForm
        key={editing === null ? 'closed' : editing === 'new' ? 'new' : editing.id}
        text={editing}
        onClose={() => setEditing(null)}
        onSaved={async (saved, isNew) => {
          setEditing(null);
          const bad = saved.untypeable ?? [];
          if (bad.length) {
            toast.info(
              `Saved “${saved.title}”, but nobody can type ${bad.length === 1 ? 'one character' : `${bad.length} characters`} in it on a ${LANGUAGE_LABEL[saved.language]} keyboard: ${untypeableList(bad)}.`,
            );
          } else toast.success(isNew ? `Added “${saved.title}”.` : `Saved “${saved.title}”.`);
          await texts.reload();
        }}
      />
    </div>
  );
}

function TextForm({
  text,
  onClose,
  onSaved,
}: {
  text: RaceText | 'new' | null;
  onClose: () => void;
  onSaved: (saved: RaceText, isNew: boolean) => Promise<void>;
}): React.JSX.Element {
  const existing = text !== null && text !== 'new' ? text : null;
  const [form, setForm] = useState<Draft>(() =>
    existing ? { title: existing.title, body: existing.body, language: existing.language, difficulty: existing.difficulty, active: existing.active } : BLANK,
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The API's answer when the text's script says another variety: the code it says.
  const [suggested, setSuggested] = useState<Language | null>(null);
  const s = stats(form.body);
  const outOfBounds = s.chars > 0 && (s.chars < MIN_CHARS || s.chars > MAX_CHARS);

  function set<K extends keyof Draft>(key: K, value: Draft[K]): void {
    setForm((f) => ({ ...f, [key]: value }));
    if (key === 'language' || key === 'body') setSuggested(null);
  }

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    // The same bounds the API enforces, said before the request is sent.
    if (s.chars < MIN_CHARS || s.chars > MAX_CHARS) {
      setProblem(`A race text has to be between ${MIN_CHARS} and ${MAX_CHARS} characters.`);
      return;
    }
    setBusy(true);
    setProblem(null);
    setSuggested(null);
    try {
      const body = { ...form, title: form.title.trim(), body: form.body.trim() };
      const saved = existing
        ? await api<RaceText>(`/admin/race/texts/${existing.id}`, { method: 'PUT', body })
        : await api<RaceText>('/admin/race/texts', { method: 'POST', body });
      await onSaved(saved, !existing);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TEXT_LANGUAGE_MISMATCH') {
        const language = (err.details as { language?: unknown } | undefined)?.language;
        if (language === 'kmr' || language === 'ckb') setSuggested(language);
      }
      setProblem(errorLine(err, 'race texts'));
    } finally {
      setBusy(false);
    }
  }

  const stored = existing?.untypeable ?? [];

  return (
    <Drawer
      open={text !== null}
      onClose={onClose}
      title={existing ? `Edit “${existing.title}”` : 'New race text'}
      footer={
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="race-text" busy={busy} disabled={!form.title.trim()}>
            {busy ? 'Saving…' : 'Save text'}
          </Button>
        </FormActions>
      }
    >
      <form id="race-text" className="form" onSubmit={(e) => void submit(e)} noValidate>
        <p className="note">This is exactly what a player types, character for character — punctuation and accents included.</p>

        {existing?.source && (
          <Banner tone="info" title={`Built in, from a ${SOURCE_LABEL[existing.source].toLowerCase()}`}>
            It follows Hevalo’s {SOURCE_LABEL[existing.source].toLowerCase()} on every release. Once you save it here, releases leave it as you left it.
          </Banner>
        )}

        {stored.length > 0 && (
          <Banner tone="warn" title="Some of it can’t be typed">
            On a {LANGUAGE_LABEL[existing!.language]} keyboard nobody can type {untypeableList(stored)}. Replace those characters, or check the
            variety is right.
          </Banner>
        )}

        <TextInput
          label="Title"
          hint="For you; racers do not see it mid-race."
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder="Helbesta welat"
          required
          maxLength={120}
          data-autofocus
        />
        <Textarea
          label="Text"
          hint={`${s.words} words · ${s.chars} characters${outOfBounds ? ` — it has to be ${MIN_CHARS}–${MAX_CHARS}` : ''}`}
          rows={7}
          className="code-area"
          value={form.body}
          onChange={(e) => set('body', e.target.value)}
          placeholder="Ez ji welatê xwe hez dikim…"
          lang={form.language === 'ckb' ? 'ckb' : 'ku'}
          dir={form.language === 'ckb' ? 'rtl' : 'ltr'}
          required
          aria-invalid={outOfBounds || undefined}
        />
        <FieldRow>
          <Select
            label="Length"
            value={String(form.difficulty)}
            onChange={(e) => set('difficulty', Number(e.target.value))}
            options={[1, 2, 3].map((d) => ({ value: String(d), label: LENGTH_LABEL[d]! }))}
          />
          <Select
            label="Variety"
            hint="Who is handed it: Kurmancî racers or Soranî ones."
            value={form.language}
            onChange={(e) => set('language', e.target.value as Language)}
            options={(Object.keys(LANGUAGE_LABEL) as Language[]).map((l) => ({ value: l, label: LANGUAGE_LABEL[l] }))}
          />
        </FieldRow>
        <Checkbox toggle label="Active" hint="In play. Turn it off to take the text out of races and keep it." checked={form.active} onChange={(v) => set('active', v)} />

        {problem && (
          <div className="field-error" role="alert">
            {problem}
            {suggested && (
              <div className="form-actions">
                <Button onClick={() => set('language', suggested)}>Make it {LANGUAGE_LABEL[suggested]}</Button>
              </div>
            )}
          </div>
        )}
      </form>
    </Drawer>
  );
}
