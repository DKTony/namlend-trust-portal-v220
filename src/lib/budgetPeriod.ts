/**
 * The dates a budget breakdown actually covers. Spending is summed across every imported
 * statement row, so the page names that range instead of implying a calendar month.
 */
export interface DatedEntry {
  date: string;
  type: 'in' | 'out';
}

const format = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Earliest and latest money-out dates, or null when there are none with a readable date. */
export function spendingPeriod(
  entries: readonly DatedEntry[]
): { from: string; to: string } | null {
  const times = entries
    .filter((e) => e.type === 'out')
    .map((e) =>
      (/^\d{4}-\d{2}-\d{2}$/.test(e.date)
        ? new Date(`${e.date}T00:00:00`)
        : new Date(e.date)
      ).getTime()
    )
    .filter(Number.isFinite);
  if (times.length === 0) return null;
  return { from: format(new Date(Math.min(...times))), to: format(new Date(Math.max(...times))) };
}
