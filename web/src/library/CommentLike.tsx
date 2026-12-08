import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useCountForms } from '../components/Count';
import { HeartIcon } from '../components/icons';
import { TickCount } from '../components/TickCount';
import { useT } from '../i18n/I18nProvider';
import { useOptimistic } from '../lib/optimistic';

/**
 * The heart under a comment: it fills at once and the server's count follows, as on a post. Signed out, or on a held
 * account, it shows the count and cannot be pressed.
 */
export function CommentLike({
  kind,
  commentId,
  likes,
  liked,
  held,
}: {
  kind: 'library' | 'image';
  commentId: string;
  likes: number;
  liked: boolean;
  held: boolean;
}): React.JSX.Element {
  const t = useT();
  const { short, whole } = useCountForms();
  const { client, status } = useAuth();
  const signedIn = status === 'signedIn';
  // What the server last said, so the shown count is that count with the reader's own press on top.
  const [heard, setHeard] = useState({ likes, liked });
  useEffect(() => setHeard({ likes, liked }), [likes, liked]);
  // Counts each press that fills the heart, so its sparks play once per press and never for one that loaded filled.
  const [pressed, setPressed] = useState(0);
  const [on, want] = useOptimistic(
    liked,
    (wanted: boolean) => client.post<{ on: boolean; likes: number; liked: boolean }>(`/comments/${kind}/${commentId}/like`, { on: wanted }),
    {
      fromAnswer: (data) => data.on,
      onSaved: (data) => setHeard({ likes: data.likes, liked: data.liked }),
    },
  );
  const count = Math.max(0, heard.likes + (on ? 1 : 0) - (heard.liked ? 1 : 0));
  const does = signedIn ? (on ? t('feed.unlike') : t('feed.like')) : t('feed.signInToLike');

  return (
    <button
      type="button"
      className={`comment-like${on ? ' is-on' : ''}${pressed > 0 ? ' just-on' : ''}`}
      disabled={!signedIn || held}
      aria-pressed={signedIn ? on : undefined}
      aria-label={count > 0 ? `${does} (${whole(count)})` : does}
      title={does}
      onClick={() => {
        want(!on);
        if (!on) setPressed((n) => n + 1);
      }}
    >
      <HeartIcon size={16} weight={on ? 'fill' : 'regular'} />
      {pressed > 0 && on && <span key={pressed} className="fcard-burst comment-burst" aria-hidden="true" />}
      {count > 0 && <TickCount value={count} format={short} className="comment-like-count" />}
    </button>
  );
}
