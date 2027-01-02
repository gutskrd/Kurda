import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ View: () => null }));
import { inked } from './Gradient.ios';

describe('a gradient the iPhone works out by itself', () => {
  it('runs downwards and evenly unless told otherwise', () => {
    expect(inked(['#fff', '#000'])).toEqual({ type: 'linear-gradient', direction: '180deg', colorStops: [{ color: '#fff' }, { color: '#000' }] });
  });

  it('runs the way it is told, each colour at its own place', () => {
    expect(inked(['#fff', '#888', '#000'], [0, 0.42, 1], 'left')).toEqual({
      type: 'linear-gradient',
      direction: '270deg',
      colorStops: [
        { color: '#fff', positions: ['0%'] },
        { color: '#888', positions: ['42%'] },
        { color: '#000', positions: ['100%'] },
      ],
    });
  });
});
