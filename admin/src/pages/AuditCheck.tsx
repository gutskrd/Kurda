import { useState } from 'react';
import { api } from '../api';
import { Banner, Button, Time, errorLine, useToast } from '../ui';

/** What the server found when it walked the trail (GET /admin/audit/integrity). */
export interface TrailCheck {
  intact: boolean;
  entries: number;
  lastSeal: { seq: number; sealedAt: string } | null;
  problem: { kind: 'changed' | 'missing' | 'relinked' | 'seal'; seq: number; at: string | null } | null;
  checkedAt: string;
}

const FOUND: Record<NonNullable<TrailCheck['problem']>['kind'], (seq: string) => string> = {
  changed: (seq) => `Entry ${seq} is not as it was written: something in it was changed afterwards.`,
  missing: (seq) => `Entry ${seq} is gone, though entries are kept for two years.`,
  relinked: (seq) => `Entry ${seq} no longer follows the one before it: entries were swapped, removed or put in.`,
  seal: (seq) => `Entry ${seq} is not the one the nightly seal noted: the trail was written again from there or earlier.`,
};

/** Walks the whole trail when asked and says, in words, whether every entry is still as it was written. */
export function AuditCheck(): React.JSX.Element {
  const toast = useToast();
  const [result, setResult] = useState<TrailCheck | null>(null);
  const [checking, setChecking] = useState(false);

  async function check(): Promise<void> {
    setChecking(true);
    try {
      setResult(await api<TrailCheck>('/admin/audit/integrity'));
    } catch (err) {
      toast.error(errorLine(err, 'the check'));
    } finally {
      setChecking(false);
    }
  }

  const again = (
    <Button onClick={() => void check()} busy={checking}>
      {result ? 'Check again' : 'Check the trail'}
    </Button>
  );
  if (!result) {
    return (
      <Banner title="Each entry is locked to the one before it" actions={again}>
        A change made behind the console’s back breaks the chain. It is checked every night, and you are emailed if it ever breaks.
      </Banner>
    );
  }
  if (result.problem) {
    return (
      <Banner tone="bad" title="Someone altered this trail" actions={again}>
        {FOUND[result.problem.kind](result.problem.seq.toLocaleString('en'))}
        {result.problem.at && (
          <>
            {' '}
            It was written <Time value={result.problem.at} />.
          </>
        )}{' '}
        The app itself never does this, so it was done in the database: change the database password and look at who has it.
      </Banner>
    );
  }
  return (
    <Banner tone="ok" title="The trail is whole" actions={again}>
      {result.entries === 1 ? 'The one entry is' : `All ${result.entries.toLocaleString('en')} entries are`} as written.{' '}
      {result.lastSeal ? (
        <>
          Last sealed <Time value={result.lastSeal.sealedAt} />.
        </>
      ) : (
        'The first nightly seal is still to come.'
      )}
    </Banner>
  );
}
