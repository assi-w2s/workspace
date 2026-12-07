// Daily Work: newest day first. Each day starts with a heading "dd/mm/yyyy" at the top.

type Block = { type?: string; content?: unknown; props?: Record<string, unknown> };

/** 07/12/2026 */
export function diaryDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

const DAY = /^\d\d\/\d\d\/\d{4}$/;
export const textOf = (b: Block): string =>
  Array.isArray(b.content) ? (b.content as { text?: string }[]).map((c) => c.text ?? '').join('') : typeof b.content === 'string' ? b.content : '';
export const isDayHeading = (b: Block, label?: string) => b.type === 'heading' && (label ? textOf(b).trim() === label : DAY.test(textOf(b).trim()));

/** Whether the diary already starts with today's heading. */
export const startsWithDay = (blocks: Block[], label: string) => blocks.length > 0 && isDayHeading(blocks[0], label);

/** The index of the last block of the top day (just before the next day's heading), or -1 if empty. */
export function topDayEnd(blocks: Block[]): number {
  if (!blocks.length) return -1;
  for (let i = 1; i < blocks.length; i++) if (isDayHeading(blocks[i])) return i - 1;
  return blocks.length - 1;
}

/** The newest written line, for Home: the first text under a day heading, or any first text. */
export function latestLine(blocks: Block[], plain: (b: Block) => string): string | null {
  for (const b of blocks) {
    if (isDayHeading(b)) continue;
    const t = plain(b).trim();
    if (t) return t;
  }
  return null;
}

const heading = (label: string) => ({ type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: label, styles: {} }], children: [] });

/** Add blocks under today's heading at the top (the heading is added first if today has none yet). */
export function addToToday(body: unknown, label: string, add: unknown[]): unknown[] {
  const blocks = Array.isArray(body) ? [...(body as Block[])] : [];
  // A fresh diary has one empty paragraph; drop it so the day starts the page.
  while (blocks.length && blocks[blocks.length - 1].type === 'paragraph' && !textOf(blocks[blocks.length - 1]) && blocks.length === 1) blocks.pop();
  if (!startsWithDay(blocks, label)) return [heading(label), ...add, ...blocks];
  const end = topDayEnd(blocks);
  // Skip trailing empty lines of today so the new text follows the last written line.
  let at = end;
  while (at > 0 && blocks[at].type === 'paragraph' && !textOf(blocks[at])) at--;
  return [...blocks.slice(0, at + 1), ...add, ...blocks.slice(at + 1)];
}
