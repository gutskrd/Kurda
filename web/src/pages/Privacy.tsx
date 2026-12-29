import { POLICY_VERSION, PROVIDER } from '@kurda/shared';
import { DocList as List, DocPage, DocParagraphs as Paragraphs, MadeBy, type DocSection } from '../components/DocPage';
import { ProviderIdentityBlock } from '../copyright/ProviderDetails';
import { useT } from '../i18n/I18nProvider';

/*
 * What Hevalo keeps, in plain words, laid out as GDPR Arts 13–14 ask: who is responsible, what is kept and where it
 * comes from, each purpose with its basis, the right to object set apart (Art. 21(4)), automated decisions (Art. 22,
 * DSA Art. 17), recipients and transfers, retention per kind, rights and the authority. Each sentence matches something
 * the product does and must change with it: data and permissions (docs/app-store/privacy.md), what the age decides
 * (api/src/users/age.ts), visibility (api/src/social) and the rankings (api/src/leaderboards), what Home has shown (api/src/feed/homeSeen.ts), pictures and their mark
 * (api/src/media), the picture check, the word filter and their limits (api/src/moderation), payment holds (api/src/fraud), spam limits
 * (api/src/trust), bot and ban checks (api/src/antibot, moderation/ban-registry.ts), staff reading of messages (shared
 * message-access.ts), unsent messages (api/src/chat), message notifications (chat/message-push.ts), the security log
 * and sightings (api/src/security, api/src/net), export and deletion (api/src/gdpr), the retention sweeps
 * (api/src/jobs), child profiles (api/src/family, docs/privacy/children.md) and what the browser keeps
 * (lib/deviceId.ts, lib/tokenStorage.ts).
 */
const SECTIONS: ReadonlyArray<DocSection> = [
  {
    title: 'privacy.collect.title',
    body: (
      <Paragraphs
        keys={[
          'privacy.collect.account',
          'privacy.collect.profile',
          'privacy.collect.content',
          'privacy.collect.home',
          'privacy.collect.learning',
          'privacy.collect.security',
          'privacy.collect.challenge',
          'privacy.collect.other',
          'privacy.collect.guest',
          'privacy.collect.sources',
          'privacy.collect.required',
        ]}
      />
    ),
  },
  {
    title: 'privacy.why.title',
    body: (
      <Paragraphs keys={['privacy.why.contract', 'privacy.why.interest', 'privacy.why.consent', 'privacy.why.law', 'privacy.why.age', 'privacy.why.never']} />
    ),
  },
  { id: 'object', title: 'privacy.object.title', body: 'privacy.object.body', callout: true },
  {
    id: 'automated',
    title: 'privacy.auto.title',
    body: <Paragraphs keys={['privacy.auto.pictures', 'privacy.auto.videos', 'privacy.auto.words', 'privacy.auto.limits', 'privacy.auto.accounts', 'privacy.auto.review']} />,
  },
  {
    title: 'privacy.visibility.title',
    body: <Paragraphs keys={['privacy.visibility.profile', 'privacy.visibility.posts', 'privacy.visibility.mentions', 'privacy.visibility.day', 'privacy.visibility.together', 'privacy.visibility.rankings', 'privacy.visibility.games', 'privacy.visibility.block']} />,
  },
  { title: 'privacy.safety.title', body: <Paragraphs keys={['privacy.safety.body', 'privacy.safety.messages', 'privacy.safety.returns']} /> },
  {
    id: 'children',
    title: 'privacy.children.title',
    body: <Paragraphs keys={['privacy.children.teens', 'privacy.children.profiles', 'privacy.children.use', 'privacy.children.parents']} />,
  },
  {
    id: 'processors',
    title: 'privacy.processors.title',
    body: (
      <>
        <List
          lead="privacy.processors.lead"
          items={['privacy.processors.hosting', 'privacy.processors.network', 'privacy.processors.email', 'privacy.processors.push', 'privacy.processors.ai']}
        />
        <Paragraphs keys={['privacy.processors.transfers', 'privacy.processors.own', 'privacy.processors.authorities']} />
      </>
    ),
  },
  { id: 'device-storage', title: 'privacy.storage.title', body: 'privacy.storage.body' },
  { title: 'privacy.permissions.title', body: 'privacy.permissions.body' },
  { title: 'privacy.payments.title', body: 'privacy.payments.body' },
  {
    id: 'retention',
    title: 'privacy.retention.title',
    body: (
      <List
        items={[
          'privacy.retention.account',
          'privacy.retention.voices',
          'privacy.retention.day',
          'privacy.retention.deletion',
          'privacy.retention.security',
          'privacy.retention.safety',
          'privacy.retention.mail',
          'privacy.retention.records',
        ]}
      />
    ),
  },
  { id: 'rights', title: 'privacy.control.title', body: <Paragraphs keys={['privacy.control.body', 'privacy.control.complain']} /> },
  { title: 'privacy.protect.title', body: 'privacy.protect.body' },
  { title: 'privacy.changes.title', body: 'privacy.changes.body' },
];

function Controller(): React.JSX.Element {
  const t = useT();
  return (
    <>
      <p>{t('privacy.controller.body')}</p>
      <ProviderIdentityBlock />
      <p>{t('privacy.controller.contacts', { members: PROVIDER.userContact.email, authorities: PROVIDER.authorityContact.email })}</p>
    </>
  );
}

const CONTROLLER: DocSection = { id: 'controller', title: 'privacy.controller.title', body: <Controller /> };

export function Privacy(): React.JSX.Element {
  return (
    <DocPage
      kicker="privacy.kicker"
      title="privacy.title"
      lead="privacy.lead"
      metaTitle="meta.privacy.title"
      metaDescription="meta.privacy.description"
      updated={POLICY_VERSION}
      contents
      sections={[CONTROLLER, ...SECTIONS]}
    >
      <MadeBy />
    </DocPage>
  );
}
