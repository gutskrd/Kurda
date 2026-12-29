import { HEVALO_LETTERING } from '@kurda/shared/src/brand/hevalo';

/** Hevalo's name in its own lettering, `size` tall in its capital; the colour is the text's it stands in. */
export function HevaloName({ size }: { size: number }): React.JSX.Element {
  const { path, width, height } = HEVALO_LETTERING;
  const scale = size / 100;
  return (
    <svg className="hevalo-name" width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Hevalo" fill="currentColor">
      <path d={path} />
    </svg>
  );
}
