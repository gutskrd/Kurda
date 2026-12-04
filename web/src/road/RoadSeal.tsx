import { useId, useMemo } from 'react';
import { ROAD_SEAL_FIELD, roadInitial, roadSealInk, roadSealSvg } from '@kurda/shared';
import { useLocale } from '../i18n/I18nProvider';
import { useDarkPage } from '../theme/useDarkPage';

/** The seal's own square, in the drawing's units, that the letter is set in. */
const BOX = 120;

/**
 * The learner's wax seal (shared `roadSealSvg`) with the first letter of the name they gave their road raised in its
 * field, lit from above like the beads around it. The letter is set in type inside the drawing, so it scales with it.
 */
export function RoadSeal({ name, size = 56, className }: { name: string; size?: number; className?: string }): React.JSX.Element {
  const dark = useDarkPage();
  const locale = useLocale();
  const id = useId();
  const wax = useMemo(() => ({ __html: roadSealSvg({ size, dark, idPrefix: `rs${id.replace(/[^\w-]/g, '')}` }) }), [size, dark, id]);
  const ink = roadSealInk(dark);
  const letter = roadInitial(name, locale);
  const x = ROAD_SEAL_FIELD.cx * BOX;
  const y = ROAD_SEAL_FIELD.cy * BOX;
  const fontSize = ROAD_SEAL_FIELD.r * BOX * 1.3;
  const text = (dx: number, dy: number, fill: string): React.JSX.Element => (
    <text x={x + dx} y={y + dy} fill={fill} fontSize={fontSize} textAnchor="middle" dominantBaseline="central">
      {letter}
    </text>
  );
  return (
    <span className={`road-seal${className ? ` ${className}` : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <span className="road-seal-wax" dangerouslySetInnerHTML={wax} />
      {letter && (
        <svg className="road-seal-letter" viewBox={`0 0 ${BOX} ${BOX}`} width={size} height={size} focusable="false">
          {text(1.4, 1.8, ink.shade)}
          {text(-0.9, -1.1, ink.light)}
          {text(0, 0, ink.face)}
        </svg>
      )}
    </span>
  );
}
