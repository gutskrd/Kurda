import { Link } from 'react-router-dom';
import { gardenGoals, hasUnlocked, type GoalProgress, type MyGarden } from '@kurda/shared';
import { CheckIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { kindNamed, visitorLabel } from './names';

/** A goal's bar: how far along, said in words beside it and to screen readers. */
function Toward({ progress, words }: { progress: GoalProgress; words: string }): React.JSX.Element {
  const share = progress.of > 0 ? Math.min(1, progress.done / progress.of) : 0;
  return (
    <div className="garden-progress">
      <div className="garden-bar" role="progressbar" aria-valuemin={0} aria-valuemax={progress.of} aria-valuenow={progress.done} aria-label={words}>
        <span style={{ width: `${share * 100}%` }} />
      </div>
      <span className="garden-progress-words">{words}</span>
    </div>
  );
}

/**
 * The garden's goals: today's three steps, each ticked once done; the next animal to come, with the beauty it waits
 * for; and the season's long goal, more land or a thing's next look. Only a guide: nothing is paid for a goal met and
 * nothing is lost for one missed, so it says where things stand and never hurries.
 */
export function GardenGoals({ garden, number }: { garden: MyGarden; number: (n: number) => string }): React.JSX.Element {
  const t = useT();
  const goals = gardenGoals(garden);
  const today: Array<{ key: string; done: boolean; words: MessageKey; learn?: true }> = [
    { key: 'learn', done: goals.today.learned, words: 'garden.goals.learn', learn: true },
    { key: 'pick', done: goals.today.picked, words: 'garden.goals.pick' },
    { key: 'pour', done: goals.today.poured, words: 'garden.goals.pour' },
  ];
  const season = goals.season;
  return (
    <section className="garden-goals" aria-labelledby="garden-goals-title">
      <h2 id="garden-goals-title" className="garden-goals-title">
        {t('garden.goals.title')}
      </h2>
      <div className="garden-goals-part">
        <h3 className="garden-goals-head">{t('garden.goals.today')}</h3>
        <ul className="garden-today">
          {today.map((step) => (
            <li key={step.key} className={`garden-today-step${step.done ? ' is-done' : ''}`}>
              <span className="garden-today-mark" aria-hidden="true">
                {step.done && <CheckIcon size={13} />}
              </span>
              {/* The lesson still to do is the way to it, named by what it does rather than a second "Start a lesson". */}
              <span className="garden-today-words">
                {step.learn && !step.done ? (
                  <Link to="/app/learn" className="reach-line garden-today-go">
                    {t(step.words)}
                  </Link>
                ) : (
                  t(step.words)
                )}
                <span className="sr-only">{step.done ? t('garden.goals.done') : t('garden.goals.notYet')}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      {/* Animals come from the visitors' day of the first week, and are spoken of from then. */}
      {hasUnlocked(garden.days, 'visitors') && (
        <div className="garden-goals-part">
          <h3 className="garden-goals-head">{t('garden.goals.visitor')}</h3>
          {goals.visitor ? (
            <>
              <p className="garden-goals-line">{t('garden.goals.visitorNext', { name: visitorLabel(t, goals.visitor.kind) })}</p>
              <Toward progress={goals.visitor.beauty} words={t('garden.goals.beauty', { done: number(goals.visitor.beauty.done), of: number(goals.visitor.beauty.of) })} />
            </>
          ) : (
            <p className="garden-goals-line">{t('garden.goals.allMet')}</p>
          )}
        </div>
      )}
      {season && (
        <div className="garden-goals-part">
          <h3 className="garden-goals-head">{t('garden.goals.season')}</h3>
          {season.goal === 'land' ? (
            <>
              <p className="garden-goals-line">{t('garden.goals.land')}</p>
              <Toward progress={season.drops} words={t('garden.goals.drops', { done: number(season.drops.done), of: number(season.drops.of) })} />
              <Toward progress={season.gewher} words={t('garden.goals.gems', { done: number(season.gewher.done), of: number(season.gewher.of) })} />
            </>
          ) : (
            <>
              <p className="garden-goals-line">{t('garden.goals.look', { name: kindNamed(t, season.kind).name, level: number(season.at) })}</p>
              <Toward progress={season.gewher} words={t('garden.goals.gems', { done: number(season.gewher.done), of: number(season.gewher.of) })} />
            </>
          )}
        </div>
      )}
    </section>
  );
}
