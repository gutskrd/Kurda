import type { ComponentProps } from 'react';
import type { GardenGlimpse } from '@kurda/shared';
import { GardenScene } from './GardenScene';
import { World } from './World';

/**
 * A garden while it is read: as it was last known, with nothing to do in it yet, or the open field of one never seen on
 * this phone. `garden` is undefined for the moment the phone is asked, when only the sky is there.
 */
export function WaitingGarden({
  garden,
  label,
  light,
  ...world
}: { garden: GardenGlimpse | null | undefined; label: string } & Pick<ComponentProps<typeof World>, 'room' | 'light' | 'shade'>): React.JSX.Element {
  const theme = garden?.theme ?? 'default';
  return (
    <World
      // A garden just remembered is laid out afresh: only for a tray does the hill glide to its place.
      key={garden === undefined ? 'asked' : 'known'}
      {...world}
      theme={theme}
      light={light}
      scene={
        garden === undefined ? null : (
          <GardenScene
            level={garden?.level ?? 1}
            theme={theme}
            things={garden?.things ?? []}
            tiles={garden?.tiles}
            stones={garden?.stones}
            width={world.room.side}
            beyond={world.room.beyond}
            label={label}
            light={light}
          />
        )
      }
    />
  );
}
