/** Days as the server's daily totals name them: YYYY-MM-DD, in UTC. */
export function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The day `n` days before `day`. */
export function daysBefore(day: string, n: number): string {
  return ymd(new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000));
}
