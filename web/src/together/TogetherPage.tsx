import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CIRCLE_MAX,
  CIRCLES_EACH,
  TOGETHER_GEWHER,
  type Cheer,
  type FriendMilestone,
  type TogetherClaimAnswer,
  type TogetherCircle,
  type TogetherView,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button, LinkButton } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { Skeleton } from '../components/Skeleton';
import { ErrorState } from '../components/states';
import { useLocale, useT } from '../i18n/I18nProvider';
import { haptic } from '../lib/haptics';
import { showSnack } from '../lib/snack';
import { playLessonSound } from '../lib/sounds';
import type { ApiResult } from '../lib/types';
import { useApiGet } from '../lib/useApi';
import { AskedCard, CircleCard } from './CircleCard';
import { CheerList, ReceivedList } from './Cheers';
import { PeoplePicker } from './PeoplePicker';
import { refusalText } from './words';
import './together.css';

/** Who the picker is choosing for: a new circle, or one more person for a circle the learner is in. */
type Picking = { circle: TogetherCircle | null } | null;

/**
 * Learning together: the learner's circles with their shared weekly goal, asks waiting for an answer, a way to start a
 * circle with family or friends, and friends' milestones to cheer. Every answer from the server is the whole view
 * again, so the page shows exactly what was saved.
 */
export function TogetherPage(): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client } = useAuth();
  const number = useCallback((n: number) => new Intl.NumberFormat(locale).format(n), [locale]);
  const { data, error, loading, reload } = useApiGet<TogetherView>('/me/together', { fresh: true });
  const [view, setView] = useState<TogetherView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [picking, setPicking] = useState<Picking>(null);
  const [leaving, setLeaving] = useState<TogetherCircle | null>(null);
  // One request at a time, so a double tap never sends a claim or an ask twice.
  const going = useRef(false);

  useEffect(() => {
    if (data) setView(data);
  }, [data]);
  const shown = view ?? data;

  /**
   * Sends one change and shows the view it answers with, or what `fold` makes of the answer for those that answer less;
   * a refusal is said in the page's own words.
   */
  const act = useCallback(
    async <T,>(key: string, send: () => Promise<ApiResult<T>>, fold?: (answer: T, before: TogetherView) => TogetherView): Promise<T | null> => {
      if (going.current) return null;
      going.current = true;
      setBusy(key);
      setFailed(null);
      try {
        const res = await send();
        if (!res.ok) {
          setFailed(refusalText(res.error, t));
          haptic('wrong');
          return null;
        }
        setView((before) => (fold ? (before ? fold(res.data, before) : before) : (res.data as TogetherView)));
        return res.data;
      } finally {
        going.current = false;
        setBusy(null);
      }
    },
    [t],
  );

  const claim = async (circle: TogetherCircle, week: string) => {
    const done = await act(`claim:${circle.id}:${week}`, () => client.post<TogetherClaimAnswer>(`/me/together/circles/${circle.id}/claim`, { week }));
    if (!done) return;
    haptic('celebrate');
    playLessonSound('reward');
    showSnack({ text: done.granted > 0 ? t('together.got', { count: number(done.granted) }) : t('together.gotNone') });
  };

  const pick = async (ids: string[]) => {
    const circle = picking?.circle ?? null;
    if (!circle) {
      const made = await act('start', () => client.post<TogetherView>('/me/together/circles', { friends: ids }));
      if (made) {
        haptic('correct');
        setPicking(null);
      }
      return;
    }
    // One ask a person, in turn, so a refusal names the right one and those before it stay asked.
    for (const id of ids) {
      const asked = await act('ask', () => client.post<TogetherView>(`/me/together/circles/${circle.id}/ask`, { friend: id }));
      if (!asked) return;
    }
    haptic('correct');
    setPicking(null);
  };

  const cheer = async (m: FriendMilestone, word: Cheer) => {
    if (m.mine === word) return;
    const done = await act(
      `cheer:${m.id}`,
      () => client.post<{ mine: Cheer }>(`/me/together/milestones/${m.id}/cheer`, { cheer: word }),
      (answer, before) => ({ ...before, milestones: before.milestones.map((x) => (x.id === m.id ? { ...x, mine: answer.mine } : x)) }),
    );
    if (done) haptic('correct');
  };

  const join = async (c: TogetherCircle) => {
    if (await act(`join:${c.id}`, () => client.post<TogetherView>(`/me/together/circles/${c.id}/join`, {}))) haptic('correct');
  };
  const leave = async (c: TogetherCircle) => {
    if (await act(`leave:${c.id}`, () => client.post<TogetherView>(`/me/together/circles/${c.id}/leave`, {}))) setLeaving(null);
  };

  const inCircle = useMemo(() => new Set(picking?.circle?.people.map((p) => p.id) ?? []), [picking]);
  const room = picking?.circle ? CIRCLE_MAX - picking.circle.people.length : CIRCLE_MAX - 1;

  const header = (
    <header className="page-header">
      <p className="eyebrow">{t('together.eyebrow')}</p>
      <h1 className="page-title">{t('together.title')}</h1>
      <p className="page-sub">{t('together.sub')}</p>
    </header>
  );

  if (!shown) {
    return (
      <div className="container together-page">
        {header}
        {error && !loading ? (
          <ErrorState message={error} onRetry={reload} />
        ) : (
          <div className="together-list" aria-busy="true">
            <Skeleton h={180} radius={16} />
            <Skeleton h={120} radius={16} />
          </div>
        )}
      </div>
    );
  }

  const asked = shown.circles.filter((c) => c.asked);
  const mine = shown.circles.filter((c) => !c.asked);
  return (
    <div className="container together-page">
      {header}
      <p className="together-how">{t('together.how', { gems: number(TOGETHER_GEWHER) })}</p>
      {failed && (
        <p className="together-failed" role="alert">
          {failed}
        </p>
      )}

      {asked.map((c) => (
        <AskedCard key={c.id} circle={c} busy={busy} onJoin={() => void join(c)} onDecline={() => void leave(c)} />
      ))}

      <section className="together-section" aria-labelledby="together-circles-title">
        <div className="together-section-head">
          <h2 className="together-heading" id="together-circles-title">
            {t('together.circles')}
          </h2>
          {mine.length > 0 && shown.canStart && (
            <Button variant="secondary" size="sm" onClick={() => setPicking({ circle: null })}>
              {t('together.start')}
            </Button>
          )}
        </div>
        {mine.length === 0 ? (
          <div className="together-card together-empty">
            <h3 className="together-empty-title">{t('together.empty.title')}</h3>
            <p className="together-note">{t('together.empty.sub')}</p>
            <div className="together-actions">
              <Button variant="primary" onClick={() => setPicking({ circle: null })} disabled={!shown.canStart}>
                {t('together.start')}
              </Button>
              <LinkButton to="/app/friends" variant="ghost">
                {t('together.empty.findFriends')}
              </LinkButton>
            </div>
          </div>
        ) : (
          mine.map((c) => (
            <CircleCard
              key={c.id}
              circle={c}
              busy={busy}
              number={number}
              onClaim={(week) => void claim(c, week)}
              onAsk={() => setPicking({ circle: c })}
              onLeave={() => setLeaving(c)}
            />
          ))
        )}
        {!shown.canStart && mine.length > 0 && <p className="together-note">{t('together.atMost', { max: number(CIRCLES_EACH) })}</p>}
      </section>

      <CheerList milestones={shown.milestones} busy={busy} number={number} onCheer={(m, c) => void cheer(m, c)} />
      <ReceivedList received={shown.received} number={number} />

      <PeoplePicker
        open={picking !== null}
        asking={Boolean(picking?.circle)}
        room={room}
        inCircle={inCircle}
        busy={busy === 'start' || busy === 'ask'}
        onClose={() => setPicking(null)}
        onPick={(ids) => void pick(ids)}
      />
      <Sheet open={leaving !== null} onClose={() => setLeaving(null)} label={t('together.leave')}>
        <h2 className="together-heading">{t('together.leave')}</h2>
        <p className="together-note">{t('together.leaveConfirm')}</p>
        <div className="together-actions">
          <Button variant="ghost" className="btn-danger-text" busy={leaving ? busy === `leave:${leaving.id}` : false} onClick={() => leaving && void leave(leaving)}>
            {t('together.leaveYes')}
          </Button>
          <Button variant="ghost" onClick={() => setLeaving(null)}>
            {t('together.stay')}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
