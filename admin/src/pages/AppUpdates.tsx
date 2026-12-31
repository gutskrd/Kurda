import { useEffect, useMemo, useState } from 'react';
import { APP_UPDATE_PLATFORMS, UPDATE_OFFER_AGAIN_DAYS, appVersionRuleProblem, compareAppVersions, type AppUpdatePlatform, type AppVersionSettings } from '@kurda/shared';
import { api } from '../api';
import { Banner, Button, ErrorState, FieldRow, FormActions, Loading, Note, PageHeader, Section, TextInput, Time, errorLine, useDialogs, useLoad, useToast } from '../ui';

interface VersionsState {
  settings: AppVersionSettings;
  updatedAt: string | null;
  updatedBy: string | null;
}

type Form = Record<AppUpdatePlatform, { minimum: string; latest: string }>;

const STORE: Record<AppUpdatePlatform, string> = { ios: 'iPhone', android: 'Android' };

function formOf(s: AppVersionSettings): Form {
  return {
    ios: { minimum: s.ios.minimum ?? '', latest: s.ios.latest ?? '' },
    android: { minimum: s.android.minimum ?? '', latest: s.android.latest ?? '' },
  };
}

function settingsOf(f: Form): AppVersionSettings {
  const rule = (r: { minimum: string; latest: string }) => ({ minimum: r.minimum.trim() || null, latest: r.latest.trim() || null });
  return { ios: rule(f.ios), android: rule(f.android) };
}

/** The first thing wrong with what was typed, before the server is asked. */
function problemOf(f: Form): string | null {
  const settings = settingsOf(f);
  for (const platform of APP_UPDATE_PLATFORMS) {
    const wrong = appVersionRuleProblem(settings[platform]);
    if (wrong) return `${STORE[platform]}: ${wrong}.`;
  }
  return null;
}

/** The stores whose oldest allowed version goes up, so more people are shut out until they update. */
function raised(before: AppVersionSettings, after: AppVersionSettings): Array<{ platform: AppUpdatePlatform; to: string }> {
  return APP_UPDATE_PLATFORMS.flatMap((platform) => {
    const from = before[platform].minimum;
    const to = after[platform].minimum;
    return to && (!from || compareAppVersions(to, from) > 0) ? [{ platform, to }] : [];
  });
}

/**
 * Asking people on an old phone app to update it. Older than the oldest allowed version, the app shows only the update
 * screen; older than the newest, it offers the update now and then. The website always runs the newest version, so it is
 * never asked. Raising the oldest allowed version is confirmed first and goes in the Security log.
 */
export function AppUpdates(): React.JSX.Element {
  const toast = useToast();
  const dialogs = useDialogs();
  const data = useLoad(() => api<VersionsState>('/admin/app-versions'), []);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (data.data) setForm(formOf(data.data.settings));
  }, [data.data]);

  const state = data.data;
  const dirty = useMemo(() => !!state && !!form && JSON.stringify(settingsOf(form)) !== JSON.stringify(state.settings), [state, form]);

  if (data.error && !state) return <ErrorState error={data.error} what="the app versions" onRetry={() => void data.reload()} />;
  if (!state || !form) return <Loading label="Loading the app versions…" />;

  const set = (platform: AppUpdatePlatform, patch: Partial<Form[AppUpdatePlatform]>): void => {
    setForm({ ...form, [platform]: { ...form[platform], ...patch } });
    setProblem(null);
  };

  async function save(): Promise<void> {
    const wrong = problemOf(form!);
    if (wrong) return setProblem(wrong);
    const next = settingsOf(form!);
    const up = raised(state!.settings, next);
    if (up.length > 0) {
      const ok = await dialogs.confirm({
        title: 'Ask older apps to update first?',
        body: (
          <>
            {up.map(({ platform, to }) => `Everyone on ${STORE[platform]} with a version older than ${to}`).join(', and ')} sees only the update screen
            until they update. Their progress is kept.
          </>
        ),
        confirmLabel: 'Ask them to update',
        tone: 'danger',
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      data.setData(await api<VersionsState>('/admin/app-versions', { method: 'PUT', body: next }));
      toast.success('Saved; phones hear of it within a minute');
    } catch (err) {
      setProblem(errorLine(err, 'the app versions'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="App updates"
        subtitle="Ask people on an old version of the phone app to update it. The website always runs the newest version, so only the phone app is asked."
      />

      {APP_UPDATE_PLATFORMS.map((platform) => (
        <Section key={platform} title={STORE[platform]}>
          <FieldRow>
            <TextInput
              label="Oldest allowed version"
              hint="Older apps show only the update screen until they update. Empty: every version may be used."
              placeholder="1.4"
              inputMode="decimal"
              maxLength={20}
              value={form[platform].minimum}
              onChange={(e) => set(platform, { minimum: e.target.value })}
            />
            <TextInput
              label="Newest version"
              hint={`Older apps are offered the update, at most once every ${UPDATE_OFFER_AGAIN_DAYS} days and never during a lesson. Empty: nothing is offered.`}
              placeholder="1.6"
              inputMode="decimal"
              maxLength={20}
              value={form[platform].latest}
              onChange={(e) => set(platform, { latest: e.target.value })}
            />
          </FieldRow>
        </Section>
      ))}

      <Note>
        Set the newest version only once that version is live in the store, or people are sent to a store page that has no update yet. Only apps from the
        first store release onwards can be asked.
      </Note>

      {problem && <Banner tone="bad">{problem}</Banner>}
      <FormActions>
        <Button variant="primary" busy={saving} disabled={!dirty} onClick={() => void save()}>
          Save
        </Button>
        {dirty && (
          <Button variant="ghost" onClick={() => setForm(formOf(state.settings))}>
            Undo changes
          </Button>
        )}
      </FormActions>
      {state.updatedBy && state.updatedAt && (
        <Note>
          Last changed by @{state.updatedBy}, <Time value={state.updatedAt} />. Every change is in the Audit log; raising the oldest allowed version is also in
          the <a href="#/security-log">Security log</a>.
        </Note>
      )}
    </div>
  );
}
