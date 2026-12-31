/** A 'details_correct' line's `meta` in the account's history: what each corrected detail was and is (api account-details.ts). */
const DETAIL_NAME = { name: 'Name', username: 'Username', email: 'Email' } as const;

/** "Username: dilo → dilovan · Email: d***@example.com → h***@example.com"; empty when nothing can be read. */
export function correctionLine(meta: unknown): string {
  if (typeof meta !== 'object' || meta === null) return '';
  const was = meta as Partial<Record<keyof typeof DETAIL_NAME, { from?: string | null; to?: string | null }>>;
  return (Object.keys(DETAIL_NAME) as Array<keyof typeof DETAIL_NAME>)
    .flatMap((key) => (was[key] ? [`${DETAIL_NAME[key]}: ${was[key].from ?? 'none'} → ${was[key].to ?? 'none'}`] : []))
    .join(' · ');
}
