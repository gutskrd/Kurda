import { TICKET_ART_BOX, TICKET_ART_OUTLINE, TICKET_ART_PERFORATION, TICKET_ART_STUB, TICKET_ART_TILES } from '@kurda/shared';

/**
 * The ticket of a game's code, in the outline the phone app draws it with: a slip cut from the page's ink with its code
 * tiles in the card's colour (invite-page.css `.ink-art`); mirrored on a right-to-left page.
 */
export function TicketArt({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg
      className={`ticket-art ink-art${className ? ` ${className}` : ''}`}
      viewBox={`-3 -6 ${TICKET_ART_BOX.width + 6} ${TICKET_ART_BOX.height + 12}`}
      width="64"
      height="44"
      aria-hidden="true"
      focusable="false"
    >
      <path className="ticket-art-body" d={TICKET_ART_OUTLINE} />
      <path className="ticket-art-stub" d={TICKET_ART_STUB} />
      <path className="ticket-art-perf" d={TICKET_ART_PERFORATION} />
      {TICKET_ART_TILES.map((tile) => (
        <rect key={tile.x} className="ticket-art-tile" x={tile.x} y={tile.y} width={tile.width} height={tile.height} rx={tile.r} />
      ))}
    </svg>
  );
}
