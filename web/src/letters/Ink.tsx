import { Fragment, useId } from 'react';
import { PAPER_W, grainHref, grainId, inkGroups, inkPasses, paintColor, passColor, strokeLayers, type Grain, type InkPass, type PaperStroke, type PaperTone, type StrokeLayer } from '@kurda/shared';

/**
 * Drawn lines as SVG, every tool laid down as its passes of paint (shared strokeLayers), as the phone and the server draw
 * them. Wax and graphite are painted with the paper's tooth in their colour, held once for each colour an SVG uses, and an
 * eraser's line is a mask over what was drawn before it.
 */

/** What a pass is painted with in the SVG whose paints begin with `id`. */
export const inkOf = (color: string, pass: Pick<InkPass, 'grain' | 'shade'>, id: string): string => {
  const own = passColor(color, pass);
  return pass.grain ? `url(#${id}${grainId(own, pass.grain)})` : own;
};

/** The grained paints that lines of these tools and colours need. */
export function Grains({ of, tone, id }: { of: readonly Pick<PaperStroke, 'tool' | 'color' | 'width'>[]; tone: PaperTone; id: string }): React.JSX.Element | null {
  const all = new Map<string, { color: string; grain: Grain }>();
  for (const stroke of of) {
    const color = paintColor(stroke.color, tone);
    for (const { grain } of inkPasses(stroke)) if (grain) all.set(`${id}${grainId(color, grain)}`, { color, grain });
  }
  if (all.size === 0) return null;
  return (
    <defs>
      {[...all].map(([key, { color, grain }]) => (
        <pattern key={key} id={key} width={grain.size} height={grain.size} patternUnits="userSpaceOnUse">
          <image href={grainHref(color, grain)} width={grain.size} height={grain.size} />
        </pattern>
      ))}
    </defs>
  );
}

function InkPath({ layer, ink }: { layer: StrokeLayer; ink: string }): React.JSX.Element {
  return layer.filled ? <path d={layer.d} fill={ink} fillOpacity={layer.opacity} /> : <path d={layer.d} fill="none" stroke={ink} strokeWidth={layer.width} strokeOpacity={layer.opacity} strokeLinecap="round" strokeLinejoin="round" />;
}

/** Lines in page units, inside an SVG of a sheet `length` long. */
export function DrawnInk({ strokes, tone, length }: { strokes: readonly PaperStroke[]; tone: PaperTone; length: number }): React.JSX.Element {
  const id = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const paths = (stroke: PaperStroke, i: number, ink?: string): React.JSX.Element[] =>
    strokeLayers(stroke).map((layer, k) => <InkPath key={`${i}.${k}`} layer={layer} ink={ink ?? inkOf(paintColor(stroke.color, tone), layer, id)} />);
  return (
    <>
      <Grains of={strokes} tone={tone} id={id} />
      {inkGroups(strokes).map(({ strokes: own, rubs }, i) => {
        const body = own.flatMap((stroke, k) => paths(stroke, k));
        if (rubs.length === 0) return <Fragment key={i}>{body}</Fragment>;
        return (
          <Fragment key={i}>
            <mask id={`${id}rub${i}`} maskUnits="userSpaceOnUse" x={0} y={0} width={PAPER_W} height={length}>
              <rect width={PAPER_W} height={length} fill="#ffffff" />
              {rubs.flatMap((rub, k) => paths(rub, k, '#000000'))}
            </mask>
            <g mask={`url(#${id}rub${i})`}>{body}</g>
          </Fragment>
        );
      })}
    </>
  );
}
