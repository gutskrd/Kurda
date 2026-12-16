import { Link } from 'react-router-dom';
import { POLICY_VERSION } from '@kurda/shared';
import { DocList, DocPage, DocParagraphs, MadeBy, type DocSection } from '../components/DocPage';
import { ContactPoints, ProviderIdentityBlock } from '../copyright/ProviderDetails';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';

/*
 * The rules in plain words, describing what the product does: who may join (shared age.ts), what may not be posted,
 * moderation and its automatic checks (api/src/moderation, api/src/trust, api/src/antibot), statements of reasons and
 * reviews (moderation/notices.ts, shared reports.ts), Zêr and the gift vault (api/src/wallet, api/src/vault), Hevalo+
 * and its gifts (shared plus.ts, api/src/plus), buying in the phone app and its fraud holds (api/src/iap,
 * api/src/fraud), the mark on pictures (api/src/media/signature.ts), deletion from Settings, and agreeing again when
 * the terms change. They also say what the law asks of a host of others' posts: the provider and how to reach them
 * (Art. 3:15d BW; DSA Arts 11–12), content rules and how they are enforced, automated tools included (DSA Art. 14; the
 * UK Online Safety Act s.10), notices from anyone and decisions with their reasons and redress (DSA Arts 16–17),
 * complaints (OSA s.21), DMCA §512 and its repeat-infringer policy, consumer law on changes, closure, liability and
 * courts (Digital Content Directive Art. 19; Art. 6:236 and 6:237 BW; Rome I Art. 6), with a short summary first since
 * many readers are teenagers.
 */

/** The rules in a few lines, for someone who will not read the rest. */
const SUMMARY: MessageKey[] = [
  'terms.summary.kind',
  'terms.summary.own',
  'terms.summary.yours',
  'terms.summary.rules',
  'terms.summary.zer',
  'terms.summary.leave',
];

export function Terms(): React.JSX.Element {
  const t = useT();
  const sections: ReadonlyArray<DocSection> = [
    {
      id: 'provider',
      title: 'terms.provider.title',
      body: (
        <>
          <p>{t('terms.provider.lead')}</p>
          <ProviderIdentityBlock />
        </>
      ),
    },
    { id: 'who', title: 'terms.who.title', body: 'terms.who.body' },
    { title: 'terms.account.title', body: 'terms.account.body' },
    {
      id: 'rules',
      title: 'terms.people.title',
      body: (
        <DocList
          lead="terms.people.lead"
          items={[
            'terms.people.harass',
            'terms.people.hate',
            'terms.people.sexual',
            'terms.people.children',
            'terms.people.selfHarm',
            'terms.people.terror',
            'terms.people.illegal',
            'terms.people.cheat',
          ]}
          after="terms.people.abuse"
        />
      ),
    },
    { title: 'terms.content.title', body: 'terms.content.body' },
    { id: 'your-promise', title: 'terms.warranty.title', body: 'terms.warranty.body' },
    { id: 'licence', title: 'terms.licence.title', body: 'terms.licence.body' },
    {
      id: 'moderation',
      title: 'terms.moderation.title',
      body: <DocParagraphs keys={['terms.moderation.body', 'terms.moderation.automatic', 'terms.moderation.actions']} />,
    },
    { id: 'reviews', title: 'terms.reasons.title', body: 'terms.moderationHow' },
    {
      id: 'notices',
      title: 'terms.notices.title',
      body: (
        <>
          <p>{t('terms.notices.body')}</p>
          <p>
            <Link className="doc-link" to="/copyright">
              {t('terms.notices.link')}
            </Link>
          </p>
        </>
      ),
    },
    // What the UK Online Safety Act asks a service to tell its users: how they and children are kept safe, and how to report and complain.
    { id: 'uk', title: 'terms.uk.title', body: <DocParagraphs keys={['terms.uk.protect', 'terms.uk.report']} /> },
    { id: 'repeat-infringers', title: 'terms.repeat.title', body: 'terms.repeat.body' },
    { title: 'terms.currency.title', body: 'terms.currency.body' },
    // The plans, the free week, the family plan and Hevalo+ as a gift (shared plus.ts, api/src/plus/gift-time.ts).
    { id: 'plus', title: 'terms.plus.title', body: 'terms.plus.body' },
    // Paying goes through the phone's app store (api/src/iap), to adults only, with refunds under its rules and the law.
    { id: 'buying', title: 'terms.purchases.title', body: 'terms.purchases.body' },
    // What is bought stays bought, except through the gift vault and the law; the shop and both apps say the same.
    { id: 'purchases-final', title: 'terms.final.title', body: 'terms.final.body' },
    { id: 'shop-items', title: 'terms.shopArt.title', body: 'terms.shopArt.body' },
    { id: 'changes-to-hevalo', title: 'terms.availability.title', body: 'terms.availability.body' },
    { id: 'closing', title: 'terms.closure.title', body: 'terms.closure.body' },
    // A host acts on notices but does not check every post first; liability stays where the law of the reader puts it.
    { id: 'responsibility', title: 'terms.responsibility.title', body: 'terms.responsibility.body' },
    {
      id: 'contact',
      title: 'terms.contact.title',
      body: (
        <>
          <p>{t('terms.contact.lead')}</p>
          <ContactPoints />
        </>
      ),
    },
    { id: 'law', title: 'terms.law.title', body: 'terms.law.body' },
    { id: 'app-stores', title: 'terms.stores.title', body: 'terms.stores.body' },
    { title: 'terms.changes.title', body: 'terms.changes.body' },
    { title: 'terms.leaving.title', body: 'terms.leaving.body' },
  ];

  return (
    <DocPage
      kicker="terms.kicker"
      title="terms.title"
      lead="terms.lead"
      metaTitle="meta.terms.title"
      metaDescription="meta.terms.description"
      updated={POLICY_VERSION}
      contents
      beforeSections={
        <section className="cr-summary" aria-labelledby="terms-summary">
          <h2 id="terms-summary">{t('terms.summary.title')}</h2>
          <ul className="doc-list">
            {SUMMARY.map((k) => (
              <li key={k}>{t(k)}</li>
            ))}
          </ul>
        </section>
      }
      sections={sections}
    >
      <MadeBy />
    </DocPage>
  );
}
