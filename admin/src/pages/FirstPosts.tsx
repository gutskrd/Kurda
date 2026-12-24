import { useState } from 'react';
import { WARM_WORDS, type QuietFirstPost, type QuietFirstPosts } from '@kurda/shared';
import { api } from '../api';
import { Badge, Button, EmptyState, ErrorState, Loading, PageHeader, Section, TextInput, Time, UserLink, errorLine, useLoad, useToast } from '../ui';

/** What each warm word means, for staff who do not read Kurdish. */
const MEANING = { welcome: 'Welcome!', hands: 'Bless your hands!', lovely: 'How lovely!' } as const;

/**
 * First posts nobody has answered (#/first-posts): the longest wait first, each answered here under the staff member's
 * own name. A minor's posts are for their friends and never listed.
 */
export function FirstPosts(): React.JSX.Element {
  const list = useLoad(() => api<QuietFirstPosts>('/admin/first-posts'), []);
  const [answered, setAnswered] = useState<readonly string[]>([]);
  const posts = list.data?.posts.filter((p) => !answered.includes(p.id)) ?? null;
  return (
    <div>
      <PageHeader title="First posts" subtitle="Someone shared something for the first time and nobody has answered. A short, warm answer from you shows them there are people here." />
      <Section flush>
        {list.error != null && !list.data ? (
          <ErrorState error={list.error} onRetry={() => void list.reload()} what="first posts" />
        ) : !posts ? (
          <Loading rows={3} />
        ) : posts.length === 0 ? (
          <EmptyState icon="check" title="Everyone has been answered">
            A first post comes here when it has waited six hours.
          </EmptyState>
        ) : (
          <ul className="fb-list" aria-label="First posts with no answer">
            {posts.map((p) => (
              <FirstPostRow key={p.id} post={p} onAnswered={() => setAnswered((a) => [...a, p.id])} />
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function FirstPostRow({ post, onAnswered }: { post: QuietFirstPost; onAnswered: () => void }): React.JSX.Element {
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(): Promise<void> {
    setBusy(true);
    try {
      await api(`/admin/first-posts/${post.id}/answer`, { method: 'POST', body: { body: text.trim() } });
      toast.success(`Answered @${post.author.username}.`);
      onAnswered();
    } catch (err) {
      toast.error(errorLine(err, 'answer'));
      setBusy(false);
    }
  }

  return (
    <li className="fb-item">
      <div className="fb-meta">
        <UserLink user={post.author} />
        <Time value={post.postedAt} />
        {post.pictures > 0 && <Badge>{post.pictures === 1 ? '1 picture' : `${post.pictures} pictures`}</Badge>}
      </div>
      {post.title && (
        <strong dir="auto">{post.title}</strong>
      )}
      <p className={`fb-comment${post.excerpt ? '' : ' subtle'}`} dir="auto">
        {post.excerpt || 'Only pictures, no words.'}
      </p>
      <form
        className="welcome-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !busy) void send();
        }}
      >
        <div className="fb-actions" role="group" aria-label="Warm words to start from">
          {WARM_WORDS.flatMap((w) =>
            ([w.kmr, w.ckb] as const).map((said) => (
              <Button key={said} variant="ghost" title={MEANING[w.key]} onClick={() => setText(said)} disabled={busy}>
                <bdi>{said}</bdi>
              </Button>
            )),
          )}
        </div>
        <TextInput label={`Your answer to @${post.author.username}`} hint="They see your name and your picture." value={text} onChange={(e) => setText(e.target.value)} maxLength={500} dir="auto" disabled={busy} />
        <div className="fb-actions">
          <Button type="submit" variant="primary" icon="chat" busy={busy} disabled={!text.trim()}>
            Answer
          </Button>
        </div>
      </form>
    </li>
  );
}
