import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { GARDEN_REACTIONS, VISIT_WATER_GEWHER, type FriendGarden, type FriendGardenAnswer, type GardenReactionKey } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Skeleton } from '../components/Skeleton';
import { EmptyState, ErrorState } from '../components/states';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { describeError } from '../lib/api';
import { haptic } from '../lib/haptics';
import { playLessonSound } from '../lib/sounds';
import { GardenScene, type SceneThing } from './GardenScene';
import { useGardenLight } from './light';
import { useMoment } from './moment';
import { REACTION_WORDS, gardenName, kindLabel } from './names';
import './garden.css';

/** Why a watering was refused, in the garden's own words. */
const REFUSED: Record<string, MessageKey> = {
  GARDEN_NOT_THIRSTY: 'garden.friend.notThirsty',
  GARDEN_HELPED: 'garden.friend.wateredToday',
  GARDEN_HELPS_USED: 'garden.friend.helpsUsed',
  GARDEN_HELPS_FULL: 'garden.friend.helpsFull',
};

const RAIN_MS = 1000;
const NONE: ReadonlySet<string> = new Set();
const spot = (u: number, v: number): string => `${u},${v}`;

/**
 * A friend's garden, visited: it stands as its owner left it, with nothing to move or buy. The visitor may leave one of
 * a few warm words and water one thirsty plant a day, which gives them a couple of gems (shared garden-visits.ts).
 */
export function FriendGardenPage(): React.JSX.Element {
  const { id = '' } = useParams();
  const { client } = useAuth();
  const t = useT();
  const locale = useLocale();
  const number = useCallback((n: number) => new Intl.NumberFormat(locale).format(n), [locale]);
  const [seen, setSeen] = useState<FriendGarden | null>(null);
  const [error, setError] = useState<{ gone: boolean; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [rain, rainOn] = useMoment(RAIN_MS, NONE);
  const light = useGardenLight(seen?.garden.theme ?? 'default');
  // One request at a time, so a double tap never sends a word or a watering twice.
  const going = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void client.get<FriendGardenAnswer>(`/gardens/${encodeURIComponent(id)}`).then((res) => {
      if (cancelled) return;
      if (res.ok) setSeen(res.data);
      else setError({ gone: res.error.code === 'GARDEN_NOT_FOUND', message: describeError(res.error, t) });
    });
    return () => {
      cancelled = true;
    };
  }, [client, id, t, attempt]);

  const send = async (key: string, path: string, body: Record<string, unknown>): Promise<FriendGardenAnswer | { code: string | null; message: string } | null> => {
    if (going.current) return null;
    going.current = true;
    setBusy(key);
    setFailed(null);
    setNote(null);
    const res = await client.post<FriendGardenAnswer>(`/gardens/${encodeURIComponent(id)}/${path}`, body);
    going.current = false;
    setBusy(null);
    if (res.ok) {
      setSeen(res.data);
      return res.data;
    }
    return { code: res.error.code ?? null, message: describeError(res.error, t) };
  };

  const thirsty = useMemo(() => new Set((seen?.thirsty ?? []).map((s) => spot(s.u, s.v))), [seen]);
  const canWater = seen !== null && !seen.watered && seen.helpsLeft > 0 && thirsty.size > 0;

  const water = async (key: string) => {
    if (!seen) return;
    const thing = seen.garden.things.find((x) => spot(x.u, x.v) === key);
    if (!thing) return;
    if (!thirsty.has(key)) {
      setFailed(null);
      setNote(t('garden.friend.notThirsty'));
      return;
    }
    playLessonSound('tree-water');
    rainOn(new Set([key]));
    const res = await send(`water:${key}`, 'water', { u: thing.u, v: thing.v });
    if (!res) return;
    if ('code' in res) {
      const words = res.code ? REFUSED[res.code] : undefined;
      setFailed(words ? t(words) : res.message);
      // A refusal means the garden has changed since it was drawn, so it is read again.
      setAttempt((n) => n + 1);
      return;
    }
    haptic('celebrate');
    setNote(res.gewher > 0 ? t('garden.friend.watered', { count: number(res.gewher) }) : t('garden.friend.thanks'));
  };

  const react = async (reaction: GardenReactionKey) => {
    if (!seen || seen.reaction === reaction) return;
    playLessonSound('tree-touch');
    const res = await send(`word:${reaction}`, 'react', { reaction });
    if (!res) return;
    if ('code' in res) setFailed(res.message);
    else setNote(t('garden.friend.said', { name: res.name }));
  };

  if (error && !seen)
    return (
      <div className="container garden-page">
        {error.gone ? (
          <EmptyState
            title={t('garden.friend.gone.title')}
            message={t('garden.friend.gone.sub')}
            action={
              <Link to="/app/friends" className="btn btn-secondary btn-sm">
                {t('garden.friend.friends')}
              </Link>
            }
          />
        ) : (
          <ErrorState message={error.message} onRetry={() => setAttempt((n) => n + 1)} />
        )}
      </div>
    );
  if (!seen)
    return (
      <div className="container garden-page" aria-busy="true">
        <Skeleton w="100%" h={420} radius="var(--r-xl)" />
      </div>
    );

  const { name, meaning } = gardenName(t, seen.name);
  const things: SceneThing[] = seen.garden.things.map((x) => ({ ...x, id: spot(x.u, x.v) }));
  const label = (x: SceneThing): string => {
    const named = kindLabel(t, x.kind);
    return x.id !== undefined && thirsty.has(x.id) ? t('garden.friend.waterThing', { name: named }) : named;
  };
  const help = seen.watered
    ? t('garden.friend.wateredToday')
    : seen.helpsLeft === 0
      ? t('garden.friend.helpsUsed')
      : thirsty.size === 0
        ? t('garden.friend.noneThirsty')
        : t('garden.friend.water', { count: number(VISIT_WATER_GEWHER) });

  return (
    <div className="container garden-page garden-friend">
      <div className="page-header">
        <span className="eyebrow">{meaning ?? t('garden.friend.eyebrow')}</span>
        <h1 className="page-title">{name}</h1>
        <p className="page-sub">
          {t('garden.friend.sub')}{' '}
          <Link to={`/app/users/${encodeURIComponent(id)}`} className="reach-line">
            {t('garden.friend.profile', { name: seen.name })}
          </Link>
        </p>
      </div>

      <GardenScene
        level={seen.garden.level}
        theme={seen.garden.theme ?? 'default'}
        light={light}
        critters
        things={things}
        tiles={seen.garden.tiles}
        label={meaning ?? name}
        rain={rain}
        thirsty={canWater ? thirsty : NONE}
        onThing={canWater ? (key) => void water(key) : undefined}
        thingLabel={label}
      />

      {note && (
        <p className="garden-note" role="status">
          {note}
        </p>
      )}
      {failed && (
        <p className="garden-failed" role="alert">
          {failed}
        </p>
      )}
      {!note && !failed && <p className="garden-step">{help}</p>}

      <section className="garden-words" aria-labelledby="garden-words-title">
        <h2 id="garden-words-title" className="garden-words-title">
          {t('garden.friend.words')}
        </h2>
        <div className="garden-words-row" role="group" aria-labelledby="garden-words-title">
          {GARDEN_REACTIONS.map((key) => (
            <button
              key={key}
              type="button"
              className={`garden-word${seen.reaction === key ? ' is-chosen' : ''}`}
              aria-pressed={seen.reaction === key}
              aria-busy={busy === `word:${key}` || undefined}
              disabled={busy !== null}
              onClick={() => void react(key)}
            >
              {t(REACTION_WORDS[key])}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
