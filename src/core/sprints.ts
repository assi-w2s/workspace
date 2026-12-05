import type { Sprint } from './model.ts';

export type SprintPhase = 'past' | 'current' | 'future';

/** Add days to an ISO date ("2026-12-05"), in UTC so time zones never shift it. */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Prefilled end date for a new Sprint: two weeks, end inclusive. */
export function defaultEnd(startsOn: string): string {
  return addDays(startsOn, 13);
}

export function phase(s: Sprint, today: string): SprintPhase {
  if (today < s.startsOn) return 'future';
  if (today > s.endsOn) return 'past';
  return 'current';
}

export function currentSprint(sprints: Sprint[], today: string): Sprint | null {
  return sprints.find((s) => phase(s, today) === 'current') ?? null;
}

/** What a Story's Sprint column shows. */
export function sprintLabel(sprintId: string | null, sprints: Sprint[], today: string): string {
  if (!sprintId) return 'Backlog';
  const s = sprints.find((x) => x.id === sprintId);
  if (!s) return 'Backlog';
  return `${s.name} (${phase(s, today)})`;
}

/** Problems with a Sprint before it is saved; empty when valid. */
export function validateSprint(candidate: Sprint, others: Sprint[]): string[] {
  const errors: string[] = [];
  if (!candidate.name.trim()) errors.push('A Sprint needs a name.');
  if (candidate.endsOn < candidate.startsOn) errors.push('The end date is before the start date.');
  for (const o of others) {
    if (o.id === candidate.id) continue;
    if (candidate.startsOn <= o.endsOn && o.startsOn <= candidate.endsOn) {
      errors.push(`It overlaps ${o.name} (${o.startsOn} to ${o.endsOn}).`);
    }
  }
  return errors;
}

/** The first Sprint that starts after `s` ends, if any: where unfinished Stories move. */
export function nextSprint(s: Sprint, sprints: Sprint[]): Sprint | null {
  return (
    sprints
      .filter((x) => x.startsOn > s.endsOn)
      .sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0] ?? null
  );
}

/** Sprints that have ended and still hold unfinished Stories: the app offers to move them. */
export function endedWithUnfinished(
  sprints: Sprint[],
  today: string,
  unfinishedCount: (sprintId: string) => number,
): Sprint[] {
  return sprints.filter((s) => phase(s, today) === 'past' && unfinishedCount(s.id) > 0);
}

/** What "New sprint" prefills: the next number, starting the day after the last Sprint ends (or today), two weeks long. */
export function suggestSprint(sprints: Sprint[], today: string): { name: string; startsOn: string; endsOn: string } {
  const last = [...sprints].sort((a, b) => a.endsOn.localeCompare(b.endsOn)).at(-1);
  const startsOn = last && last.endsOn >= today ? addDays(last.endsOn, 1) : today;
  const nums = sprints.map((s) => Number(s.name.match(/^S(\d+)$/i)?.[1] ?? 0));
  return { name: `S${Math.max(0, ...nums) + 1}`, startsOn, endsOn: defaultEnd(startsOn) };
}
