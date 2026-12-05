import { generateKeyBetween } from 'fractional-indexing';

/** Rank for a Story dropped between two neighbours (null = list edge). */
export function rankBetween(before: string | null, after: string | null): string {
  return generateKeyBetween(before, after);
}

/** Rank for a new Story at the end of the list. */
export function rankAfterLast(ranks: string[]): string {
  const last = ranks.length ? [...ranks].sort()[ranks.length - 1] : null;
  return generateKeyBetween(last, null);
}

/**
 * Rank for moving an item so it lands at `toIndex` in `ordered` (already sorted,
 * the moved item removed from it).
 */
export function rankForIndex(ordered: string[], toIndex: number): string {
  const i = Math.max(0, Math.min(toIndex, ordered.length));
  return generateKeyBetween(ordered[i - 1] ?? null, ordered[i] ?? null);
}
