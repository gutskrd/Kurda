import { describe, expect, it, vi } from 'vitest';
const clear = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('../../modules/hevalo-front', () => ({ front: { clearEdgesAsync: clear } }));
import { clearEdges } from './clearEdges';

describe('a list without the system’s haze', () => {
  it('is named to the phone by its own scroller, and only once it is there', () => {
    clearEdges(null);
    clearEdges({ getScrollableNode: () => null });
    expect(clear).not.toHaveBeenCalled();
    clearEdges({ getScrollableNode: () => 42 });
    expect(clear).toHaveBeenCalledWith(42);
  });
});
