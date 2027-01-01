import { front } from '../../modules/hevalo-front';

/** How often the phone is asked whether it is still moving something; by the first time, a quick one has done. */
const ASK_MS = 1200;
/** How long it is asked at most. */
const PATIENCE_MS = 15_000;

let round = 0;

/**
 * Puts an iPhone's screen reader back on what stands in front after a page or a sheet has closed: at once, for one a
 * finger pulled away, and again until nothing has moved twice in a row. A busy phone begins sending away what was closed
 * seconds later, and the page under it stays out of reach until then.
 */
export function settleFront(): void {
  if (!front) return;
  const phone = front;
  const mine = (round += 1);
  const since = Date.now();
  let still = 0;
  const again = async (): Promise<void> => {
    const moving = await phone.movingAsync().catch(() => false);
    if (mine !== round) return;
    void phone.settleAsync();
    still = moving ? 0 : still + 1;
    if (still < 2 && Date.now() - since < PATIENCE_MS) setTimeout(() => void again(), ASK_MS);
  };
  void phone.settleAsync();
  setTimeout(() => void again(), ASK_MS);
}
