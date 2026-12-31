import { LinkButton } from '../components/Button';
import { DocPage } from '../components/DocPage';
import { FaqList } from '../components/FaqList';
import { useT } from '../i18n/I18nProvider';
import { FAQ } from '../landing/faq';
import { openedInApp } from '../lib/inApp';

/**
 * Every question on one page; the front page carries the first six. Opened from the phone app, it leaves out when the
 * apps are coming and the ways to start on the website.
 */
export function Faq(): React.JSX.Element {
  const t = useT();
  const inApp = openedInApp();
  return (
    <DocPage
      kicker="faq.kicker"
      title="faq.title"
      lead="faq.lead"
      metaTitle="meta.faq.title"
      metaDescription="meta.faq.description"
      sections={[]}
    >
      <FaqList entries={inApp ? FAQ.filter((e) => e.id !== 'app') : FAQ} structuredData />
      {!inApp && (
        <div className="lp-actions doc-foot">
          <LinkButton to="/start" size="lg">
            {t('landing.hero.start')}
          </LinkButton>
          <LinkButton to="/app/games" variant="secondary" size="lg">
            {t('landing.hero.play')}
          </LinkButton>
        </div>
      )}
    </DocPage>
  );
}
