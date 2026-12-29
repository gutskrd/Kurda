import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LONGEST_FACE, LONGEST_SENT, readyToSend } from './readyToSend';

const made = vi.hoisted(() => ({ sizes: [] as unknown[], saved: [] as unknown[], broken: false }));

vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate: () => ({
      resize: (size: unknown) => made.sizes.push(size),
      release: () => undefined,
      renderAsync: async () => {
        if (made.broken) throw new Error('no room');
        return {
          release: () => undefined,
          saveAsync: async (how: { format: string }) => {
            made.saved.push(how);
            return { uri: `file:///made.${how.format}`, width: 1536, height: 2048 };
          },
        };
      },
    }),
  },
}));

const photo = { uri: 'file:///one.jpg', contentType: 'image/jpeg', width: 1536, height: 2048, bytes: 900_000 };

describe('a picture on its way to the server', () => {
  beforeEach(() => {
    made.sizes.length = 0;
    made.saved.length = 0;
    made.broken = false;
  });

  it('goes as it is when it already fits', async () => {
    expect(await readyToSend(photo)).toBe(photo);
    expect(made.saved).toEqual([]);
  });

  it('is brought down by its longest edge, whichever way it is held', async () => {
    const sent = await readyToSend({ ...photo, width: 6048, height: 8064, bytes: 12_000_000, altText: 'Çem' });
    expect(sent).toEqual({ uri: 'file:///made.jpeg', contentType: 'image/jpeg', width: 1536, height: 2048, altText: 'Çem' });
    await readyToSend({ ...photo, width: 8064, height: 6048 });
    expect(made.sizes).toEqual([{ height: LONGEST_SENT }, { width: LONGEST_SENT }]);
  });

  it('is brought down further where the server keeps less of it', async () => {
    await readyToSend(photo, LONGEST_FACE);
    expect(made.sizes).toEqual([{ height: LONGEST_FACE }]);
  });

  it('becomes a JPEG when the server cannot read it, at its own size', async () => {
    const sent = await readyToSend({ ...photo, uri: 'file:///one.heic', contentType: 'image/heic' });
    expect(sent.contentType).toBe('image/jpeg');
    expect(made.sizes).toEqual([]);
  });

  it('keeps a PNG a PNG, unless it is too heavy to send', async () => {
    expect((await readyToSend({ ...photo, contentType: 'image/png', height: 2796 })).contentType).toBe('image/png');
    expect((await readyToSend({ ...photo, contentType: 'image/png', bytes: 7_000_000 })).contentType).toBe('image/jpeg');
  });

  it('goes as it was when no copy can be made', async () => {
    made.broken = true;
    const large = { ...photo, width: 6048, height: 8064 };
    expect(await readyToSend(large)).toBe(large);
  });
});
