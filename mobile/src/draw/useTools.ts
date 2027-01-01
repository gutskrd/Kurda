import { useEffect, useMemo, useState } from 'react';
import type { Paint } from '@kurda/shared';
import { START_SIZES, widthAt, type HandTool, type Pen, type Sizes } from './drawKit';
import { useLastWhile } from '../theme/useLastWhile';

/** What the hand held last, kept while the app is open, so the next sheet is drawn on with it; no paint is the paper's own ink. */
const NOTHING_YET: { tool: HandTool; paint: Paint | null; sizes: Sizes } = { tool: 'pen', paint: null, sizes: START_SIZES };
let heldLast = NOTHING_YET;
export const putToolsBack = (): void => void (heldLast = NOTHING_YET);

export interface Tools {
  tool: HandTool;
  onTool: (tool: HandTool) => void;
  paint: Paint;
  onPaint: (paint: Paint) => void;
  /** How thick the tool in hand draws, as a share of its range; the bucket shows the pen's. */
  size: number;
  onSize: (share: number) => void;
  /** What a finger draws with; null for the bucket. */
  pen: Pen | null;
}

/** What a hand draws with on a sheet whose own ink is `ink`. */
export function useTools(ink: Paint): Tools {
  const [tool, onTool] = useState<HandTool>(heldLast.tool);
  const [picked, setPicked] = useState<Paint | null>(heldLast.paint);
  const [sizes, setSizes] = useState<Sizes>(heldLast.sizes);
  useEffect(() => void (heldLast = { tool, paint: picked, sizes }), [tool, picked, sizes]);
  const paint = picked ?? ink;
  const sized = tool === 'bucket' ? 'pen' : tool;
  const pen = useMemo(() => (tool === 'bucket' ? null : { tool, color: paint, width: widthAt(tool, sizes[tool]) }), [tool, paint, sizes]);
  /** A paint is picked to draw with, so the eraser is put down for the tool that was in hand before it. */
  const before = useLastWhile<HandTool>(tool !== 'eraser', tool === 'eraser' ? 'pen' : tool);
  return {
    tool,
    onTool,
    paint,
    onPaint: (next) => {
      setPicked(next);
      if (tool === 'eraser') onTool(before);
    },
    size: sizes[sized],
    onSize: (share) => setSizes((all) => ({ ...all, [sized]: share })),
    pen,
  };
}
