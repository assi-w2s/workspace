import type { Page } from './model.ts';

/** The Epic a Story belongs to (its Epic relation holds at most one Page id). */
export function epicOf(story: Page): string | null {
  const v = story.props.epic;
  if (Array.isArray(v)) return v[0] ?? null;
  return typeof v === 'string' && v ? v : null;
}

/** An Epic's points: the sum over its Stories not in Trash, and how many of them are done. */
export function epicPoints(
  epicId: string,
  pages: Page[],
  isDone: (p: Page) => boolean,
): { total: number; done: number } {
  let total = 0;
  let done = 0;
  for (const p of pages) {
    if (p.deletedAt || !p.types.includes('story') || epicOf(p) !== epicId) continue;
    const pts = typeof p.props.points === 'number' ? p.props.points : 0;
    total += pts;
    if (isDone(p)) done += pts;
  }
  return { total, done };
}

/** Epic and Story are exclusive Types on one Page. */
export function typesProblem(types: string[]): string | null {
  return types.includes('epic') && types.includes('story') ? 'A Page cannot be both an Epic and a Story.' : null;
}

/** Epics and Stories carry a visible number. */
export function needsNumber(types: string[]): boolean {
  return types.includes('epic') || types.includes('story');
}

/** What a relation may link to: the Epic property links only to Epics. Undefined: any Page. */
export function relationTarget(propId: string): { type: string; single: boolean } | undefined {
  return propId === 'epic' ? { type: 'epic', single: true } : undefined;
}
