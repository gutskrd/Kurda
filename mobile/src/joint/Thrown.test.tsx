// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));

import { makeMutable } from 'react-native-reanimated';
import type { JointPerson, RojReaction } from '@kurda/shared';
import type { SheetAt } from '../draw/DrawSheet';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { ThrownFaces } from './Thrown';
import { together } from './together';

afterEach(() => {
  cleanup();
  resetHaptics();
});

const zelal = { id: 'zelal', username: 'zelal', displayName: 'Zelal', avatarUrl: null } as JointPerson;
const at = { scale: 0.4, view: makeMutable({ zoom: 1, x: 0, y: 0 }), stage: { width: 400, height: 560 } } as unknown as SheetAt;

function rise(faces: readonly (readonly [string, RojReaction])[]) {
  const here = { ...together(), landed: vi.fn() };
  here.hear({ type: 'joint_live', by: 'zelal', page: 'p1', at: [500, 1000], doing: 'look' });
  for (const [by, face] of faces) here.throwFace(by, face);
  renderWithProviders(<ThrownFaces here={here} people={[zelal]} page="p1" at={at} />);
  return here;
}

describe('a face thrown to everybody', () => {
  it('rises from the hand of whoever threw it, with their picture, and is let go', () => {
    const here = rise([['zelal', '😂']]);
    const face = screen.getByTestId('joint-thrown');
    expect(face.textContent).toContain('😂');
    // 500 and 1000 of the page's units, from its middle.
    expect([face.style.left, face.style.top]).toEqual(['172px', '372px']);
    expect(within(face).getAllByRole('img', { hidden: true }).length).toBeGreaterThan(0);
    expect(here.landed).toHaveBeenCalledWith(1);
  });

  it('is felt when it is a friend’s, not when it is one’s own', () => {
    const felt: string[] = [];
    onHaptic((name) => felt.push(name));
    rise([['me', '👍']]);
    expect(screen.getByTestId('joint-thrown').textContent).toBe('👍');
    expect(felt).toEqual([]);
    cleanup();
    rise([['zelal', '👍']]);
    expect(felt).toEqual(['tap']);
  });
});
