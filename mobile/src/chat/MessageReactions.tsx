import { Suspense, lazy, useCallback, useState } from 'react';
import type { MessageFace, MessageReactionCount, MessageReactor } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { Reactor } from '../roj/RojFaces';
import { WhoReacted } from '../roj/WhoReacted';
import type { MessageActions } from './reactions';

// The camera comes with the first face taken, not with every chat.
const FaceCameraOver = lazy(() => import('../roj/FaceCameraOver').then((m) => ({ default: m.FaceCameraOver })));

interface Reacting {
  id: string;
  body: string | null;
  reactions?: MessageReactionCount[];
  faces?: MessageFace[];
}

/** What reacting in a thread opens over it: everybody who reacted to a message, and the camera for a face not made yet. */
export function MessageReactions<M extends Reacting>({
  actions,
  path,
  seenBy,
}: {
  actions: MessageActions<M>;
  /** Where who reacted to a message is read. */
  path: (messageId: string) => string;
  /** Who will see the face being taken. */
  seenBy: string;
}): React.JSX.Element {
  const { asking, ask, answering } = actions;
  const { taking } = answering;
  // The one last asked about, still there while its sheet goes down.
  const [last, setLast] = useState<M | null>(null);
  if (asking && asking !== last) setLast(asking);
  return (
    <>
      {last ? <Who key={last.id} message={last} open={asking !== null} path={path} onTakeOff={() => actions.takeOff(last)} onClose={() => ask(null)} /> : null}
      {taking ? (
        <Suspense fallback={null}>
          <FaceCameraOver mark={taking.mark} who={seenBy} onGive={(how) => answering.give(taking.to, taking.mark, how)} onLeave={answering.leave} />
        </Suspense>
      ) : null}
    </>
  );
}

function Who<M extends Reacting>({ message, open, path, onTakeOff, onClose }: { message: M; open: boolean; path: (messageId: string) => string; onTakeOff: () => void; onClose: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { id, reactions } = message;
  const read = useCallback(async () => {
    const res = await client.get<{ people: MessageReactor[] }>(path(id));
    if (!res.ok) return res;
    return { ...res, data: { people: res.data.people, marks: (reactions ?? []).map((r) => ({ reaction: r.emoji, count: r.count })) } };
  }, [client, path, id, reactions]);
  return <WhoReacted open={open} read={read} mayTakeOff={(p: Reactor) => p.user.id === user?.id} onTakeOff={onTakeOff} onClose={onClose} testID="message-reactors" />;
}
