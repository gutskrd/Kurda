import { useState } from 'react';
import { LOGO_MOODS, LOGO_SHOWN_DAYS, addDays, logoOn, logoTimes, type LogoDay, type LogoMood } from '@kurda/shared';
import { api } from '../api';
import { Badge, Button, Drawer, ErrorState, Loading, PageHeader, Section, Switch, TextInput, errorLine, shortDate, useLoad, useToast } from '../ui';

interface LogoDaysState {
  days: LogoDay[];
  tried: LogoMood | null;
}

const FACE: Record<LogoMood, { name: string; about: string }> = {
  newroz: { name: 'Newroz', about: 'His antlers burn like torches.' },
  yelda: { name: 'Yelda night', about: 'Caught with his cheeks full of pomegranate.' },
  ziman: { name: 'Kurdish Language Day', about: 'His tongue out, with an Ê on it.' },
  ala: { name: 'Flag Day', about: 'The flag painted on his cheeks.' },
  behar: { name: 'Spring', about: 'Blossom in his antlers and a butterfly on his nose.' },
  berf: { name: 'First snow', about: 'Snow on his antlers and his nose.' },
  xew: { name: 'Asleep', about: 'Fast asleep, for a quiet moment.' },
  sev: { name: 'New chapter', about: 'A whole apple in his mouth, for something new to learn.' },
};

const picture = (mood: LogoMood | null): string => (mood ? `/brand/logo/${mood}.webp` : '/brand/hevalo-192.webp');
const today = (): string => new Date().toISOString().slice(0, 10);
const shown = (day: string): string => shortDate(new Date(`${day}T12:00:00`));
/** A day of the year as a whole date, for the browser's own date field, and back. */
const dated = (day: string | null): string => (day ? `${today().slice(0, 4)}-${day}` : '');
const yearly = (date: string): string | null => date.slice(5) || null;

function daysLine(d: LogoDay): string {
  if (!d.starts || !d.ends) return 'Only by hand';
  const [from, until] = [shown(dated(d.starts)), shown(dated(d.ends))];
  return `${from === until ? from : `${from} – ${until}`}${d.active ? '' : ', off'}`;
}

/** One face: its days every year, showing it right away, and trying it on one's own phone. */
function FaceDrawer({ day, tried, onClose, onChange }: { day: LogoDay; tried: boolean; onClose: () => void; onChange: (state: LogoDaysState, said: string) => void }) {
  const [starts, setStarts] = useState(dated(day.starts));
  const [ends, setEnds] = useState(dated(day.ends));
  const [active, setActive] = useState(day.active);
  const [until, setUntil] = useState(day.shownUntil ?? addDays(today(), 1));
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const face = FACE[day.mood];
  const changed = yearly(starts) !== day.starts || yearly(ends) !== day.ends || active !== day.active;

  async function send(what: string, path: string, body: object, said: string): Promise<void> {
    setBusy(what);
    setProblem(null);
    try {
      onChange(await api<LogoDaysState>(`/admin/logo-days/${path}`, { method: 'PUT', body }), said);
    } catch (err) {
      setProblem(errorLine(err, 'the logo days'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Drawer open title={face.name} onClose={onClose}>
      <div className="logo-face">
        <img src={picture(day.mood)} width={112} height={112} alt="" />
        <p>{face.about}</p>
      </div>
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      <Section
        title="Every year"
        description="On these days the logo in the app wears this face by itself. The year you see does not matter."
        actions={<Switch on={active} label={`${face.name} every year`} onToggle={() => setActive(!active)} />}
      >
        <div className="logo-dates">
          <TextInput label="First day" type="date" value={starts} onChange={(e) => (setStarts(e.target.value), !ends && setEnds(e.target.value))} />
          <TextInput label="Last day" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />
        </div>
        <Button
          variant="primary"
          busy={busy === 'days'}
          disabled={!changed}
          onClick={() => void send('days', day.mood, { starts: yearly(starts), ends: yearly(ends), active }, `Saved the days of “${face.name}”.`)}
        >
          Save
        </Button>
      </Section>
      <Section title="Right away" description="Everyone sees it the next time they open the app, until the end of the last day.">
        <TextInput label="Until" type="date" min={today()} max={addDays(today(), LOGO_SHOWN_DAYS)} value={until} onChange={(e) => setUntil(e.target.value)} />
        <div className="button-row logo-right-away">
          <Button busy={busy === 'shown'} disabled={!until} onClick={() => void send('shown', 'shown', { mood: day.mood, until }, `Everyone sees “${face.name}” until ${shown(until)}.`)}>
            Show everyone
          </Button>
          <Button
            icon="phone"
            busy={busy === 'tried'}
            onClick={() =>
              void send('tried', 'tried', { mood: tried ? null : day.mood }, tried ? 'Your phone wears the usual logo again.' : 'Close Hevalo on your phone and open it again.')
            }
          >
            {tried ? 'Take it off my phone' : 'Try it on my phone'}
          </Button>
        </div>
      </Section>
    </Drawer>
  );
}

/**
 * Hevalo's logo on its own days (api/src/logodays): the faces it can wear inside the phone app, each with its days every
 * year. One can be shown to everyone right away, or tried on one's own phone first, all without a new version of the app.
 */
export function LogoDays(): React.JSX.Element {
  const toast = useToast();
  const data = useLoad(() => api<LogoDaysState>('/admin/logo-days'), []);
  const [open, setOpen] = useState<LogoMood | null>(null);
  const [busy, setBusy] = useState(false);
  const state = data.data;
  if (data.error && !state) return <ErrorState error={data.error} what="the logo days" onRetry={() => void data.reload()} />;
  if (!state) return <Loading label="Loading the logo days…" />;

  const now = logoOn(logoTimes(state.days, today()), today());
  const byHand = state.days.find((d) => d.shownUntil !== null);
  const opened = state.days.find((d) => d.mood === open);

  async function backToDays(): Promise<void> {
    setBusy(true);
    try {
      data.setData(await api<LogoDaysState>('/admin/logo-days/shown', { method: 'PUT', body: { mood: null, until: null } }));
      toast.success('The logo follows its days again.');
    } catch (err) {
      toast.error(errorLine(err, 'the logo days'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader title="Logo days" subtitle="Hevalo’s other faces for the logo inside the phone app. The icon on people’s home screens stays as it is." />
      <Section>
        <div className="logo-now">
          <img src={picture(now)} width={88} height={88} alt="" />
          <div>
            <h2>{now ? FACE[now].name : 'The usual logo'}</h2>
            <p>{byHand ? `Shown to everyone until ${shown(byHand.shownUntil!)}` : 'What everyone sees today'}</p>
          </div>
          {byHand && (
            <Button busy={busy} onClick={() => void backToDays()}>
              Stop showing it
            </Button>
          )}
        </div>
      </Section>
      <ul className="logo-days">
        {LOGO_MOODS.map((mood) => {
          const d = state.days.find((x) => x.mood === mood)!;
          return (
            <li key={mood}>
              <button type="button" className="logo-day" onClick={() => setOpen(mood)}>
                <img src={picture(mood)} width={192} height={192} alt="" className={d.active || d.shownUntil ? undefined : 'is-off'} />
                <span className="row-title">{FACE[mood].name}</span>
                <span className="row-sub">{daysLine(d)}</span>
                {state.tried === mood && <Badge tone="ok">On your phone</Badge>}
              </button>
            </li>
          );
        })}
      </ul>
      {opened && (
        <FaceDrawer
          key={opened.mood}
          day={opened}
          tried={state.tried === opened.mood}
          onClose={() => setOpen(null)}
          onChange={(next, said) => {
            data.setData(next);
            setOpen(null);
            toast.success(said);
          }}
        />
      )}
    </div>
  );
}
