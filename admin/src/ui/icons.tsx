/**
 * The console's icons, the same pictures as in the app: those Hevalo draws itself (shared `HEVALO_GLYPHS`) and, for the
 * rest, the app's icon family (`icon-paths.ts`, generated with the app's own). They are inline, so the CSP needs no new
 * source. Every icon is decorative (aria-hidden); the text beside it is what assistive technology reads.
 */
import { HEVALO_GLYPHS, type HevaloGlyph } from '@kurda/shared';
import { ICON_PATHS, ICON_VIEWBOX, type IconName as FamilyIconName } from './icon-paths';

/** The console's names for the icons Hevalo draws itself. */
const OWN = {
  home: 'home',
  'home-fill': 'home-fill',
  person: 'person',
  chat: 'chat',
  flag: 'flag',
  game: 'game',
  eye: 'eye',
  eyeOff: 'eye-off',
  face: 'smiley',
  none: 'block',
  check: 'check',
  edit: 'pencil',
  trash: 'trash',
  copy: 'copy',
} as const satisfies Record<string, HevaloGlyph>;

export type IconName = FamilyIconName | keyof typeof OWN;

const isOwn = (name: IconName): name is keyof typeof OWN => name in OWN;

/** The same icon filled in, for the tab one is on; an icon with no filled drawing stays as it is. */
const FILLED: Partial<Record<IconName, IconName>> = { home: 'home-fill', users: 'users-fill', mic: 'mic-fill', star: 'star-fill' };

export function Icon({ name, size = 20, filled = false, className }: { name: IconName; size?: number; filled?: boolean; className?: string }): React.JSX.Element {
  const shown = (filled && FILLED[name]) || name;
  const paths: readonly string[] = isOwn(shown) ? HEVALO_GLYPHS[OWN[shown]] : ICON_PATHS[shown];
  return (
    <svg
      className={`icon${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox={`0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}`}
      fill="currentColor"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
