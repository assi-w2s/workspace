// A Page as Markdown, for the nightly export: properties at the top (front matter), then the title and body.
import { visibleId } from './git.ts';
import type { Page, Property, PropertyValue } from './model.ts';

export interface LinkCtx {
  pageLabel: (id: string) => string; // "WS-2 Recipes" or a title
  pagePath: (id: string) => string; // relative path to the Page's file
  imagePath: (url: string) => string; // relative path to an exported image
  viewName: (id: string) => string | null;
}

export interface PageCtx extends LinkCtx {
  properties: Property[];
  typeName: (id: string) => string;
  personName: (id: string) => string;
  sprintName: (id: string) => string;
}

type Inline = { type: string; text?: string; styles?: Record<string, unknown>; href?: string; content?: Inline[]; props?: Record<string, unknown> };
type Block = { type: string; props?: Record<string, unknown>; content?: unknown; children?: Block[] };

const LIST = new Set(['bulletListItem', 'numberedListItem', 'checkListItem']);
const escapeCell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

function inline(content: unknown, ctx: LinkCtx): string {
  if (!Array.isArray(content)) return '';
  return (content as Inline[]).map((c) => {
    if (c.type === 'text') {
      let s = c.text ?? '';
      if (!s.trim()) return s;
      const st = c.styles ?? {};
      if (st.code) s = '`' + s + '`';
      if (st.bold) s = `**${s}**`;
      if (st.italic) s = `_${s}_`;
      if (st.strike) s = `~~${s}~~`;
      return s;
    }
    if (c.type === 'link') return `[${inline(c.content, ctx)}](${c.href ?? ''})`;
    if (c.type === 'pageMention') {
      const id = String(c.props?.pageId ?? '');
      return `[${ctx.pageLabel(id)}](${ctx.pagePath(id)})`;
    }
    return c.text ?? '';
  }).join('');
}

function table(content: unknown, ctx: LinkCtx): string[] {
  const rows = ((content as { rows?: { cells: unknown[] }[] })?.rows ?? []).map((r) =>
    r.cells.map((cell) => escapeCell(inline(Array.isArray(cell) ? cell : (cell as { content?: unknown })?.content, ctx))));
  if (!rows.length) return [];
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(rows[0]), line(rows[0].map(() => '---')), ...rows.slice(1).map(line)];
}

/** One block as lines, its children indented under it. */
function block(b: Block, ctx: LinkCtx): string[] {
  const text = inline(b.content, ctx);
  const kids = b.children?.length ? blocksToMarkdown(b.children, ctx).split('\n').map((l) => (l ? '  ' + l : l)) : [];
  const p = b.props ?? {};
  switch (b.type) {
    case 'heading': return [`${'#'.repeat(Math.min(6, Number(p.level ?? 1)))} ${text}`, ...kids];
    case 'bulletListItem': return [`- ${text}`, ...kids];
    case 'numberedListItem': return [`1. ${text}`, ...kids];
    case 'checkListItem': return [`- [${p.checked ? 'x' : ' '}] ${text}`, ...kids];
    case 'quote': return [`> ${text}`, ...kids];
    case 'toggleListItem': return ['<details>', `<summary>${text}</summary>`, '', ...(b.children?.length ? blocksToMarkdown(b.children, ctx).split('\n') : []), '</details>'];
    case 'codeBlock': return ['```' + String(p.language ?? '').replace(/^text$/, ''), inline(b.content, ctx), '```'];
    case 'table': return table(b.content, ctx);
    case 'image': return [`![${String(p.caption ?? p.name ?? '')}](${ctx.imagePath(String(p.url ?? ''))})`];
    case 'file': case 'video': case 'audio': return [`[${String(p.name ?? p.url ?? 'file')}](${String(p.url ?? '')})`];
    case 'subpage': { const id = String(p.pageId ?? ''); return [`Sub-page: [${ctx.pageLabel(id)}](${ctx.pagePath(id)})`]; }
    case 'view': { const n = ctx.viewName(String(p.viewId ?? '')); return n ? [`_Table: ${n}_`] : []; }
    default: return [text, ...kids];
  }
}

export function blocksToMarkdown(blocks: unknown, ctx: LinkCtx): string {
  if (!Array.isArray(blocks)) return '';
  const out: string[] = [];
  let prevList = false;
  for (const b of blocks as Block[]) {
    const lines = block(b, ctx);
    if (!lines.length || (lines.length === 1 && !lines[0] && b.type === 'paragraph' && !b.children?.length)) {
      continue; // empty paragraphs are spacing in the editor, not content
    }
    const isList = LIST.has(b.type);
    if (out.length) out.push(...(isList && prevList ? [] : ['']));
    out.push(...lines);
    prevList = isList;
  }
  return out.join('\n');
}

const yaml = (v: unknown) => JSON.stringify(v);
const key = (k: string) => (/^[A-Za-z][\w ()-]*$/.test(k) ? k : JSON.stringify(k));
const empty = (v: PropertyValue | undefined) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

export function pageToMarkdown(page: Page, ctx: PageCtx): string {
  const list = (v: PropertyValue): string[] => (Array.isArray(v) ? v : [String(v)]);
  const fm: string[] = [];
  if (page.number !== null) fm.push(`id: ${yaml(visibleId(page.number))}`);
  fm.push(`title: ${yaml(page.title || 'Untitled')}`);
  if (page.types.length) fm.push(`type: ${yaml(page.types.map(ctx.typeName))}`);
  for (const prop of ctx.properties) {
    const v = page.props[prop.id];
    if (empty(v)) continue;
    const opt = (id: string) => prop.options?.find((o) => o.id === id)?.name ?? id;
    let out: unknown;
    switch (prop.kind) {
      case 'select': out = prop.multiple ? list(v!).map(opt) : opt(String(v)); break;
      case 'status': out = opt(String(v)); break;
      case 'person': out = list(v!).map(ctx.personName); break;
      case 'relation': out = list(v!).map(ctx.pageLabel); break;
      case 'sprint': out = ctx.sprintName(String(v)); break;
      default: out = v;
    }
    fm.push(`${key(prop.name)}: ${yaml(out)}`);
  }
  fm.push(`created: ${yaml(page.createdAt)}`, `last_edited: ${yaml(page.updatedAt)}`);
  const body = blocksToMarkdown(page.body, ctx);
  return ['---', ...fm, '---', '', `# ${page.title || 'Untitled'}`, '', ...(body ? [body, ''] : [])].join('\n');
}

// ---- Markdown → editor blocks (what Claude writes through the MCP tools) ----

export interface OutBlock { type: string; props?: Record<string, unknown>; content?: unknown; children?: OutBlock[] }
type OutInline = { type: 'text'; text: string; styles: Record<string, boolean> } | { type: 'link'; href: string; content: OutInline[] } | { type: 'pageMention'; props: { pageId: string } };

/** Inline Markdown: **bold**, _italic_ / *italic*, `code`, ~~strike~~, [text](url), [[WS-12]] or [[Title]] links to Pages. */
export function inlineFromMarkdown(s: string, resolve: (ref: string) => string | null): OutInline[] {
  const out: OutInline[] = [];
  const re = /\[\[([^\]]+)\]\]|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|~~([^~]+)~~|`([^`]+)`|(?<![\w*])[_*]([^_*]+)[_*](?![\w*])/g;
  let last = 0;
  const text = (t: string, styles: Record<string, boolean> = {}) => { if (t) out.push({ type: 'text', text: t, styles }); };
  for (const m of s.matchAll(re)) {
    text(s.slice(last, m.index));
    last = m.index! + m[0].length;
    if (m[1] !== undefined) {
      const id = resolve(m[1].trim());
      if (id) out.push({ type: 'pageMention', props: { pageId: id } });
      else text(m[0]);
    } else if (m[2] !== undefined) out.push({ type: 'link', href: m[3], content: [{ type: 'text', text: m[2], styles: {} }] });
    else if (m[4] !== undefined) text(m[4], { bold: true });
    else if (m[5] !== undefined) text(m[5], { strike: true });
    else if (m[6] !== undefined) text(m[6], { code: true });
    else if (m[7] !== undefined) text(m[7], { italic: true });
  }
  text(s.slice(last));
  return out;
}

export function markdownToBlocks(md: string, resolve: (ref: string) => string | null): OutBlock[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const root: OutBlock[] = [];
  // Nesting for list items, by indent.
  const stack: { indent: number; block: OutBlock }[] = [];
  const add = (b: OutBlock, indent = -1) => {
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = indent >= 0 && stack.length ? stack[stack.length - 1].block : null;
    if (parent) (parent.children ??= []).push(b); else root.push(b);
    if (indent >= 0) stack.push({ indent, block: b });
    else stack.length = 0;
  };
  const inl = (s: string) => inlineFromMarkdown(s, resolve);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) { stack.length = 0; continue; }
    const fence = line.match(/^\s*```(\w*)\s*$/);
    if (fence) {
      const code: string[] = [];
      while (++i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i]);
      add({ type: 'codeBlock', props: { language: fence[1] || 'text' }, content: [{ type: 'text', text: code.join('\n'), styles: {} }] });
      continue;
    }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { add({ type: 'heading', props: { level: Math.min(3, m[1].length) }, content: inl(m[2]) }); continue; }
    if ((m = line.match(/^(\s*)[-*]\s+\[([ xX])\]\s+(.*)$/))) { add({ type: 'checkListItem', props: { checked: m[2] !== ' ' }, content: inl(m[3]) }, m[1].length); continue; }
    if ((m = line.match(/^(\s*)[-*]\s+(.*)$/))) { add({ type: 'bulletListItem', content: inl(m[2]) }, m[1].length); continue; }
    if ((m = line.match(/^(\s*)\d+[.)]\s+(.*)$/))) { add({ type: 'numberedListItem', content: inl(m[2]) }, m[1].length); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { add({ type: 'quote', content: inl(m[1]) }); continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(line)) continue;
    add({ type: 'paragraph', content: inl(line.trim()) });
  }
  return root;
}
