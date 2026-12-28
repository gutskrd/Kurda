import { memo } from 'react';
import { SvgXml } from 'react-native-svg';
import { TOOL_PICTURE, drawToolSvg } from '@kurda/shared';
import type { HandTool } from './drawKit';

/** A drawing tool as it stands in the tray, its tip in the colour it draws (shared art/draw-tools.ts). */
export const ToolPicture = memo(function ToolPicture({ tool, ink, width = TOOL_PICTURE.width }: { tool: HandTool; ink: string; width?: number }): React.JSX.Element {
  return <SvgXml xml={drawToolSvg(tool, ink)} width={width} height={(width * TOOL_PICTURE.height) / TOOL_PICTURE.width} />;
});
