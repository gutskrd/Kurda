import { DocPage } from '../components/DocPage';
import { FaqList } from '../components/FaqList';
import { FAQ } from '../landing/faq';
import { StoreButtons } from '../landing/StoreButtons';
import { openedInApp } from '../lib/inApp';

/**
 * Every question on one page; the front page carries the first six. Opened from the phone app, it leaves out when the
 * apps are coming and the store buttons.
 */
export function Faq(): React.JSX.Element {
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
        <div className="doc-foot">
          <StoreButtons />
        </div>
      )}
    </DocPage>
  );
}
