import type { JointPerson } from '@kurda/shared';
import { Avatar } from '../profile/Avatar';
import { shownName } from '../social/format';
import { MakerFaces } from '../social/Makers';

/** Who else is on a board: two of their faces as on the post it becomes, or the one there is. */
export function BoardFaces({ people, size, ground }: { people: readonly JointPerson[]; size: number; ground: string }): React.JSX.Element {
  const [only] = people;
  if (people.length !== 1 || !only) return <MakerFaces people={people} size={size} ground={ground} />;
  return <Avatar name={shownName(only)} size={size} photoUrl={only.avatarUrl} />;
}
