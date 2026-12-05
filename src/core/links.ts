/**
 * Page links inside a BlockNote body. A link to a Page is an inline content
 * node `{ type: 'pageMention', props: { pageId } }`; a Sub-page is a block
 * `{ type: 'subpage', props: { pageId } }`. Both count as links for
 * "Linked from".
 */
export function linkedPageIds(body: unknown): string[] {
  const found = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const n of node) walk(n);
      return;
    }
    if (!node || typeof node !== 'object') return;
    const o = node as Record<string, unknown>;
    if ((o.type === 'pageMention' || o.type === 'subpage') && o.props && typeof o.props === 'object') {
      const id = (o.props as Record<string, unknown>).pageId;
      if (typeof id === 'string' && id) found.add(id);
    }
    for (const k of ['content', 'children', 'rows', 'cells']) if (k in o) walk(o[k]);
    // Table content nests cells inside rows inside a `content` object.
    if (o.type === 'tableContent' && Array.isArray(o.rows)) walk(o.rows);
  };
  walk(body);
  return [...found];
}

/** Plain text of a body, for search and for the snippet under a backlink. */
/** Text of a body; `label` names linked Pages (e.g. "WS-1 Picture reuse"). */
export function plainText(body: unknown, max = 2000, label?: (pageId: string) => string): string {
  const parts: string[] = [];
  const walk = (node: unknown): void => {
    if (parts.join(' ').length > max) return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const o = node as Record<string, unknown>;
    if (o.type === 'text' && typeof o.text === 'string') parts.push(o.text);
    const props = o.props as Record<string, unknown> | undefined;
    if (label && o.type === 'pageMention' && typeof props?.pageId === 'string') parts.push(label(props.pageId));
    for (const k of ['content', 'children', 'rows', 'cells']) if (k in o) walk(o[k]);
  };
  walk(body);
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
