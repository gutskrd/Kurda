import { useMemo, useState } from 'react';
import { nextChest, withOpened, type QuestRow } from '@kurda/shared';

export interface ChestRun {
  /** The quests as read, with those whose chests were opened since marked open. */
  rows: QuestRow[];
  /** The chest that would open next, or null when none waits. */
  waiting: QuestRow | null;
  /** The chest on screen (ChestScreen), or null. */
  chest: QuestRow | null;
  /** How many were opened since the quests were read. */
  opened: number;
  open: (row: QuestRow) => void;
  /** From ChestScreen: whether the chest on screen is open now. */
  close: (isOpen: boolean) => void;
}

/**
 * Quests' chests opened one after another, on the quests' page and among a lesson's results. Closing an opened chest
 * goes on to the next one waiting; one left shut ends the run, since whatever kept it shut would keep the next.
 * `onOver` is called when nothing more opens.
 */
export function useChestRun(read: readonly QuestRow[], onOver?: () => void): ChestRun {
  const [openedIds, setOpenedIds] = useState<string[]>([]);
  const [chest, setChest] = useState<QuestRow | null>(null);
  const rows = useMemo(() => withOpened(read, openedIds), [read, openedIds]);
  const close = (isOpen: boolean): void => {
    if (!chest) return;
    if (isOpen) setOpenedIds((ids) => [...ids, chest.id]);
    const next = isOpen ? nextChest(withOpened(rows, [chest.id]), chest.id) : null;
    setChest(next);
    if (!next) onOver?.();
  };
  return { rows, waiting: nextChest(rows), chest, opened: openedIds.length, open: setChest, close };
}
