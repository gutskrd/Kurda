import { useState } from 'react';
import { api } from '../api';
import { Button, Checkbox, Drawer, ErrorState, FormActions, Icon, Loading, PageHeader, Section, SwitchCard, Table, Textarea, TextInput, errorLine, useDialogs, useLoad, useToast, type Column } from '../ui';

interface Variant {
  key: string;
  weight: number;
}
interface Experiment {
  key: string;
  description: string | null;
  enabled: boolean;
  variants: Variant[];
}

/** One variant's week one, as GET /admin/experiments/:key/results reads it (api/src/experiments/readout.ts). */
export interface VariantResult {
  variant: string;
  exposed: number;
  settled: number;
  reached: number;
  rate: number | null;
  vsControl: { difference: number; z: number; verdict: 'better' | 'worse' | 'unclear' | 'too_few' } | null;
}

const KEY = /^[a-z0-9][a-z0-9_]*$/;
/** How many people each side needs a week in before the server calls a difference (MIN_SETTLED in readout.ts). */
const ENOUGH = 200;

/** Each variant's share, as a person reads it: "control 50% · new 50%". */
export function shares(variants: readonly Variant[]): string {
  const total = variants.reduce((n, v) => n + v.weight, 0);
  return variants.map((v) => `${v.key} ${total > 0 ? Math.round((v.weight / total) * 100) : 0}%`).join(' · ');
}

/** A variant's week one against control, as a person reads it: "+4.2 points: clearly better". */
export function standing(v: VariantResult): string {
  if (!v.vsControl) return v.variant === 'control' ? 'The baseline' : 'No control to compare with';
  const points = Math.abs(v.vsControl.difference * 100).toFixed(1);
  const signed = v.vsControl.difference > 0 ? `+${points}` : v.vsControl.difference < 0 ? `−${points}` : points;
  switch (v.vsControl.verdict) {
    case 'better':
      return `${signed} points: clearly better`;
    case 'worse':
      return `${signed} points: clearly worse`;
    case 'unclear':
      return `${signed} points: not clear yet`;
    case 'too_few':
      return `${signed} points so far: too few to tell (${ENOUGH} a week in on each side)`;
  }
}

/** Feature flags, on or off for everyone, and A/B tests, which split people between variants by weight; no deploy needed. */
export function Experiments(): React.JSX.Element {
  const toast = useToast();
  const dialogs = useDialogs();
  const list = useLoad(() => api<{ experiments: Experiment[] }>('/admin/experiments').then((r) => r.experiments), []);
  const [editing, setEditing] = useState<Experiment | 'new' | null>(null);
  const [reading, setReading] = useState<Experiment | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(e: Experiment): Promise<void> {
    if (e.enabled) {
      const yes = await dialogs.confirm({
        title: `Turn “${e.key}” off?`,
        body: 'Everyone gets “control” straight away. Turning it on again puts each person back in the same variant, as long as the variants have not changed.',
        confirmLabel: 'Turn off',
        tone: 'danger',
      });
      if (!yes) return;
    }
    setBusy(e.key);
    try {
      await api(`/admin/experiments/${encodeURIComponent(e.key)}/enabled`, { method: 'POST', body: { enabled: !e.enabled } });
      toast.success(`“${e.key}” is ${e.enabled ? 'off' : 'on'}.`);
      await list.reload();
    } catch (err) {
      toast.error(errorLine(err, 'feature flags'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Feature flags"
        subtitle="Switch a feature on or off for everyone, or split people between variants to compare them. No deploy needed."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>
            New flag
          </Button>
        }
      />
      {list.error != null && !list.data ? (
        <Section>
          <ErrorState error={list.error} onRetry={() => void list.reload()} what="feature flags" compact />
        </Section>
      ) : !list.data ? (
        <Section>
          <Loading rows={3} />
        </Section>
      ) : list.data.length === 0 ? (
        <Section>
          <p className="subtle">No flags yet.</p>
        </Section>
      ) : (
        <ul className="switch-cards" aria-label="Feature flags">
          {[...list.data].sort((x, y) => Number(y.enabled) - Number(x.enabled) || x.key.localeCompare(y.key)).map((e) => (
            <SwitchCard key={e.key} title={<code className="strong-code">{e.key}</code>} sub={e.description} on={e.enabled} label={e.key} busy={busy === e.key} onToggle={() => void toggle(e)}>
              <Split variants={e.variants} />
              <div className="button-row">
                {e.variants.length > 1 && (
                  <Button icon="chart" onClick={() => setReading(e)}>
                    Results
                  </Button>
                )}
                <Button icon="edit" onClick={() => setEditing(e)}>
                  Edit
                </Button>
              </div>
            </SwitchCard>
          ))}
        </ul>
      )}
      {reading && <Results key={reading.key} flag={reading} onClose={() => setReading(null)} />}
      {editing && (
        <FlagForm
          key={editing === 'new' ? 'new' : editing.key}
          flag={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async (key) => {
            setEditing(null);
            toast.success(`Saved “${key}”.`);
            await list.reload();
          }}
        />
      )}
    </div>
  );
}

/** How the people are shared out: one bar in as many pieces as there are variants, each named with its share below. */
function Split({ variants }: { variants: Experiment['variants'] }): React.JSX.Element {
  const total = variants.reduce((n, v) => n + v.weight, 0) || 1;
  return (
    <div className="split">
      <div className="split-bar" aria-hidden="true">
        {variants.map((v) => (
          <span key={v.key} style={{ flexGrow: v.weight }} />
        ))}
      </div>
      <dl className="facts">
        {variants.map((v) => (
          <div key={v.key}>
            <dt>{v.key}</dt>
            <dd>{Math.round((v.weight / total) * 100)}%</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Each variant's week one, Hevalo's number, and whether it beats control yet (docs/analytics/dashboards.md). */
function Results({ flag, onClose }: { flag: Experiment; onClose: () => void }): React.JSX.Element {
  const results = useLoad(
    () => api<{ variants: VariantResult[] }>(`/admin/experiments/${encodeURIComponent(flag.key)}/results`).then((r) => r.variants),
    [flag.key],
  );
  const columns: Column<VariantResult>[] = [
    { key: 'variant', header: 'Variant', card: 'title', cell: (v) => <code className="strong-code">{v.variant}</code> },
    { key: 'exposed', header: 'Saw it', align: 'end', cell: (v) => v.exposed.toLocaleString('en') },
    { key: 'settled', header: 'A week in', align: 'end', cell: (v) => v.settled.toLocaleString('en') },
    {
      key: 'rate',
      header: 'Week one',
      align: 'end',
      cell: (v) => (v.rate === null ? '—' : `${Math.round(v.rate * 100)}% (${v.reached.toLocaleString('en')} of ${v.settled.toLocaleString('en')})`),
    },
    { key: 'standing', header: 'Against control', cell: (v) => standing(v) },
  ];
  return (
    <Drawer open onClose={onClose} title={`How “${flag.key}” is doing`}>
      <p className="subtle">
        Week one is the share of people who learned on 3 of the 7 days from the day they first saw their variant, counted once
        that week is over. Only accounts that agreed to analytics are counted, and children never are.
      </p>
      <Table
        caption={`Week one by variant for ${flag.key}`}
        columns={columns}
        rows={results.data ?? null}
        rowKey={(v) => v.variant}
        loading={results.loading}
        error={results.error}
        onRetry={() => void results.reload()}
        what="results"
        empty="Nobody has seen this flag yet."
      />
    </Drawer>
  );
}

function FlagForm({ flag, onClose, onSaved }: { flag: Experiment | null; onClose: () => void; onSaved: (key: string) => Promise<void> }): React.JSX.Element {
  const [key, setKey] = useState(flag?.key ?? '');
  const [description, setDescription] = useState(flag?.description ?? '');
  const [enabled, setEnabled] = useState(flag?.enabled ?? false);
  const [variants, setVariants] = useState<Array<{ key: string; weight: string }>>(
    flag ? flag.variants.map((v) => ({ key: v.key, weight: String(v.weight) })) : [
      { key: 'control', weight: '1' },
      { key: 'treatment', weight: '1' },
    ],
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const parsed = variants.map((v) => ({ key: v.key.trim(), weight: Number(v.weight) }));
    if (!KEY.test(key.trim())) return setProblem('The key is lower-case letters, digits and _, starting with a letter or digit.');
    if (parsed.length === 0) return setProblem('Add at least one variant.');
    if (parsed.some((v) => !KEY.test(v.key))) return setProblem('Each variant’s name is lower-case letters, digits and _.');
    if (new Set(parsed.map((v) => v.key)).size !== parsed.length) return setProblem('Two variants have the same name.');
    if (parsed.some((v) => !Number.isFinite(v.weight) || v.weight < 0)) return setProblem('A weight is a number of 0 or more.');
    if (parsed.every((v) => v.weight === 0)) return setProblem('At least one variant needs a weight above 0.');
    setBusy(true);
    setProblem(null);
    try {
      await api('/admin/experiments', { method: 'POST', body: { key: key.trim(), description: description.trim() || null, enabled, variants: parsed } });
      await onSaved(key.trim());
    } catch (err) {
      setProblem(errorLine(err, 'feature flags'));
    } finally {
      setBusy(false);
    }
  }

  const total = variants.reduce((n, v) => n + (Number(v.weight) || 0), 0);
  return (
    <Drawer
      open
      onClose={onClose}
      title={flag ? `Edit “${flag.key}”` : 'New flag'}
      footer={
        <FormActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="flag-form" busy={busy}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </FormActions>
      }
    >
      <form id="flag-form" className="form" onSubmit={(e) => void save(e)}>
        <TextInput
          label="Key"
          hint={flag ? 'The key cannot change: the app asks for the flag by it.' : 'What the app asks for: lower case, digits and _.'}
          value={key}
          onChange={(e) => setKey(e.target.value.toLowerCase())}
          readOnly={!!flag}
          required
          maxLength={64}
          autoCapitalize="off"
          spellCheck={false}
          placeholder="new_onboarding"
        />
        <Textarea label="What it is for" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} rows={2} />
        <fieldset className="ex-list">
          <legend>Variants and their weights</legend>
          {variants.map((v, i) => (
            <div key={i} className="ex-list-row">
              <input
                aria-label={`Variant ${i + 1} name`}
                value={v.key}
                onChange={(e) => setVariants(variants.map((x, j) => (j === i ? { ...x, key: e.target.value.toLowerCase() } : x)))}
                autoCapitalize="off"
                spellCheck={false}
              />
              <input
                aria-label={`Variant ${i + 1} weight`}
                className="weight-input"
                inputMode="decimal"
                value={v.weight}
                onChange={(e) => setVariants(variants.map((x, j) => (j === i ? { ...x, weight: e.target.value } : x)))}
              />
              <span className="weight-share subtle" aria-hidden="true">
                {total > 0 ? `${Math.round(((Number(v.weight) || 0) / total) * 100)}%` : '—'}
              </span>
              {variants.length > 1 && (
                <button type="button" className="icon-button ghost" aria-label={`Remove variant ${i + 1}`} title={`Remove variant ${i + 1}`} onClick={() => setVariants(variants.filter((_, j) => j !== i))}>
                  <Icon name="close" />
                </button>
              )}
            </div>
          ))}
          {variants.length < 20 && (
            <button type="button" className="ghost ex-add" onClick={() => setVariants([...variants, { key: '', weight: '1' }])}>
              <Icon name="plus" />
              Add a variant
            </button>
          )}
        </fieldset>
        <Checkbox toggle label="On" hint="Off gives everyone “control”." checked={enabled} onChange={setEnabled} />
        {problem && (
          <p className="field-error" role="alert">
            {problem}
          </p>
        )}
      </form>
    </Drawer>
  );
}
