import { HEVALO_LETTERING, HEVALO_PLUS_LETTERING } from '@kurda/shared/src/brand/hevalo';

/** Hevalo's name, or Hevalo+, in its own lettering, `size` tall in its capital; the colour is the text's it stands in. */
export function HevaloName({ plus = false, size }: { plus?: boolean; size: number }): React.JSX.Element {
  const { path, width, height } = plus ? HEVALO_PLUS_LETTERING : HEVALO_LETTERING;
  const scale = size / 100;
  return (
    <svg className="hevalo-name" width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={plus ? 'Hevalo+' : 'Hevalo'} fill="currentColor">
      <path d={path} />
    </svg>
  );
}
