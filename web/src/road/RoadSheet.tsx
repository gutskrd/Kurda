import { useEffect, useState } from 'react';
import {
  GOAL_OPTIONS,
  ROAD_DIALECTS,
  ROAD_FOR,
  ROAD_LEVELS,
  ROAD_NAME_MAX,
  ROAD_TITLE_MAX,
  ROAD_WHEN,
  defaultRoadTitle,
  parseRoadPlan,
  type DailyGoalStatus,
  type GoalOption,
  type RoadDialect,
  type RoadFor,
  type RoadLevel,
  type RoadView,
  type RoadWhen,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { useLocale, useT } from '../i18n/I18nProvider';
import { RoadCard } from './RoadCard';
import { RoadChoices } from './RoadChoices';
import { rememberRoadDialect } from '../stories/prefs';
import { DIALECT_WORDS, FOR_CHOICES, GOAL_WORDS, LEVEL_WORDS, WHEN_WORDS } from './words';

/**
 * Changing the road later, from the pencil on its card: the name, its title, which Kurdish, who it is for, where they
 * start, the lessons a day and when in the day, with the card redrawn as they go. Saved whole (PUT /me/road); the day it
 * was first sealed stays.
 */
export function RoadSheet({
  road,
  goal,
  open,
  onClose,
  onSaved,
}: {
  road: RoadView;
  goal: GoalOption;
  open: boolean;
  onClose: () => void;
  onSaved: (goal: DailyGoalStatus) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client, refreshUser } = useAuth();
  const [name, setName] = useState(road.name);
  const [title, setTitle] = useState(road.title ?? '');
  const [dialect, setDialect] = useState<RoadDialect | null>(road.dialect);
  const [whom, setWhom] = useState<RoadFor>(road.for);
  const [level, setLevel] = useState<RoadLevel>(road.level);
  const [daily, setDaily] = useState<GoalOption>(goal);
  const [when, setWhen] = useState<RoadWhen | null>(road.when);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Each opening starts from the road as it is now.
  useEffect(() => {
    if (!open) return;
    setName(road.name);
    setTitle(road.title ?? '');
    setDialect(road.dialect);
    setWhom(road.for);
    setLevel(road.level);
    setDaily(goal);
    setWhen(road.when);
    setProblem(null);
  }, [open, road, goal]);

  const plan = parseRoadPlan({ name, title: title.trim() || null, dialect, for: whom, level, goal: daily, when });

  async function save(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!plan) {
      setProblem(t('road.invalid'));
      return;
    }
    setBusy(true);
    const res = await client.put<{ road: RoadView; goal: DailyGoalStatus }>('/me/road', plan);
    setBusy(false);
    if (!res.ok) {
      setProblem(t('road.saveFailed'));
      return;
    }
    rememberRoadDialect(res.data.road.dialect);
    onSaved(res.data.goal);
    await refreshUser();
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} label={t('road.edit')} className="road-sheet">
      <h2 className="road-sheet-title">{t('road.edit')}</h2>
      <RoadCard road={{ name: name.trim() || road.name, title: title.trim() || null, for: whom }} goal={daily} />
      <form className="road-sheet-form" onSubmit={save} noValidate>
        <div className="field">
          <label className="field-label" htmlFor="road-name">
            {t('start.name.label')}
          </label>
          <input
            id="road-name"
            className="input"
            value={name}
            maxLength={ROAD_NAME_MAX}
            autoComplete="given-name"
            onChange={(e) => {
              setName(e.target.value);
              setProblem(null);
            }}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="road-title">
            {t('start.title.label')}
          </label>
          <input
            id="road-title"
            className="input"
            value={title}
            maxLength={ROAD_TITLE_MAX}
            placeholder={defaultRoadTitle(name.trim() || road.name, locale)}
            autoComplete="off"
            onChange={(e) => {
              setTitle(e.target.value);
              setProblem(null);
            }}
          />
        </div>
        <RoadChoices
          chips
          legend={t('start.dialect.title')}
          value={dialect}
          options={ROAD_DIALECTS.map((k) => ({ value: k, label: t(DIALECT_WORDS[k].label) }))}
          onChange={setDialect}
        />
        <RoadChoices
          chips
          legend={t('landing.who.title')}
          value={whom}
          options={ROAD_FOR.map((k) => ({ value: k, label: t(FOR_CHOICES[k].label) }))}
          onChange={setWhom}
        />
        <RoadChoices
          chips
          legend={t('start.level.title')}
          value={level}
          options={ROAD_LEVELS.map((k) => ({ value: k, label: t(LEVEL_WORDS[k].label) }))}
          onChange={setLevel}
        />
        <RoadChoices
          chips
          legend={t('start.goal.title')}
          value={daily}
          options={GOAL_OPTIONS.map((g) => ({ value: g, label: t(GOAL_WORDS[g].label) }))}
          onChange={setDaily}
        />
        <RoadChoices
          chips
          legend={t('start.when.title')}
          value={when}
          options={ROAD_WHEN.map((w) => ({ value: w, label: t(WHEN_WORDS[w]) }))}
          onChange={setWhen}
        />
        {problem && (
          <p className="field-problem" role="alert">
            {problem}
          </p>
        )}
        <Button type="submit" block disabled={busy}>
          {t('road.save')}
        </Button>
      </form>
    </Sheet>
  );
}
