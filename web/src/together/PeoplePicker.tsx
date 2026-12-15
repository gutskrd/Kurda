import { useEffect, useState } from 'react';
import { CIRCLE_MAX, CIRCLES_EACH, type TogetherFriend } from '@kurda/shared';
import { Avatar } from '../components/Avatar';
import { Button, LinkButton } from '../components/Button';
import { CheckIcon } from '../components/icons';
import { Sheet } from '../components/Sheet';
import { Skeleton } from '../components/Skeleton';
import { useLocale, useT } from '../i18n/I18nProvider';
import { useApiGet } from '../lib/useApi';

/**
 * Choosing who to learn with: the learner's family first, then their friends. Someone already in as many circles as
 * anyone may be, or already in this circle, is shown but cannot be picked, so the list never hides a familiar face.
 * `room` is how many more people fit; `inCircle` names those already there when asking into an existing circle.
 */
export function PeoplePicker({
  open,
  asking,
  room,
  inCircle,
  busy,
  onClose,
  onPick,
}: {
  open: boolean;
  /** asking into an existing circle rather than starting one */
  asking: boolean;
  room: number;
  inCircle: ReadonlySet<string>;
  busy: boolean;
  onClose: () => void;
  onPick: (ids: string[]) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const number = (n: number) => new Intl.NumberFormat(locale).format(n);
  const { data, error, loading, reload } = useApiGet<{ people: TogetherFriend[] }>(open ? '/me/together/people' : null, { fresh: true });
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    if (open) setPicked([]);
  }, [open]);

  const toggle = (id: string) => setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length < room ? [...now, id] : now));
  const people = data?.people ?? [];
  const groups = [
    { key: 'family', title: t('together.pick.family'), list: people.filter((p) => p.family) },
    { key: 'friends', title: t('together.pick.friends'), list: people.filter((p) => !p.family) },
  ].filter((g) => g.list.length > 0);
  const title = asking ? t('together.pick.askTitle') : t('together.pick.title');

  return (
    <Sheet open={open} onClose={onClose} label={title} className="together-picker">
      <h2 className="together-heading">{title}</h2>
      {loading && !data && (
        <div className="together-list" aria-hidden="true">
          <Skeleton h={56} radius={12} />
          <Skeleton h={56} radius={12} />
          <Skeleton h={56} radius={12} />
        </div>
      )}
      {error && (
        <div className="together-picker-error" role="alert">
          <p className="together-note">{error}</p>
          <Button variant="secondary" size="sm" onClick={reload}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {data && people.length === 0 && (
        <div className="together-picker-empty">
          <p className="together-note">{t('together.pick.none')}</p>
          <LinkButton to="/app/friends" variant="secondary" size="sm">
            {t('together.empty.findFriends')}
          </LinkButton>
        </div>
      )}
      {groups.map((g) => (
        <section key={g.key} className="together-pick-group" aria-label={g.title}>
          <h3 className="together-pick-title">{g.title}</h3>
          <ul className="together-list">
            {g.list.map((p) => {
              const there = inCircle.has(p.id);
              const blocked = there || p.full;
              const chosen = picked.includes(p.id);
              const reason = there ? t('together.pick.inCircle') : p.full ? t('together.pick.full', { max: number(CIRCLES_EACH) }) : null;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    className={`together-pick${chosen ? ' is-chosen' : ''}`}
                    aria-pressed={chosen}
                    disabled={blocked || (!chosen && picked.length >= room)}
                    onClick={() => toggle(p.id)}
                  >
                    <Avatar url={p.avatarUrl} glyphSize={20} />
                    <span className="together-pick-name">
                      <span>{p.name}</span>
                      {reason && <span className="together-note">{reason}</span>}
                    </span>
                    <span className="together-pick-tick" aria-hidden="true">
                      {chosen && <CheckIcon size={16} />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {people.length > 0 && (
        <div className="together-picker-foot">
          <p className="together-note" aria-live="polite">
            {t('together.pick.count', { count: number(picked.length), max: number(Math.min(room, CIRCLE_MAX - 1)) })}
          </p>
          <Button variant="primary" block busy={busy} disabled={picked.length === 0} onClick={() => onPick(picked)}>
            {asking ? t('together.pick.ask') : t('together.pick.go')}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
