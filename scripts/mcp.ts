// The Workspace as an MCP server, so Claude Code in any project can read and change it.
// Claude Code starts this script and talks to it over stdin/stdout; it calls the running app on
// http://127.0.0.1:4317 (WORKSPACE_URL to change it). Register once for every project:
//   claude mcp add --scope user my-workspace -- node ~/Projects/workspace/scripts/mcp.ts   ("workspace" is a reserved name)
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { Workspace, WorkspaceError } from '../src/mcp/workspace.ts';

const base = process.env.WORKSPACE_URL ?? 'http://127.0.0.1:4317';
const ws = new Workspace((path, init) => fetch(base + path, init), base);

const server = new McpServer(
  { name: 'workspace', version: '1.0.0' },
  {
    instructions: [
      "The owner's personal Workspace app: one Database of Pages shown in Sections (Documentation, Meetings, Manuals, Action items, Backlog, Sprints).",
      'Call workspace_overview first to learn the Types, properties with their options, Sprints and people.',
      'Use names as the owner sees them ("Important & urgent", "In progress", "S3", "WS-12"); the tools translate them.',
      'Before changing a Page, find it with search_pages or list_section so you change the right one. Say what you changed, with WS ids.',
    ].join(' '),
  },
);

/** Every tool answers JSON; Workspace errors come back as readable messages Claude can act on. */
const run = (fn: () => Promise<unknown>) => async () => {
  try {
    return { content: [{ type: 'text' as const, text: JSON.stringify(await fn(), null, 2) }] };
  } catch (e) {
    const msg = e instanceof WorkspaceError ? e.message : `Unexpected error: ${(e as Error).message}`;
    return { content: [{ type: 'text' as const, text: msg }], isError: true };
  }
};

const props = z.record(z.string(), z.unknown()).describe(
  'Property values by property name, as shown in the app. Select/status/sprint: option name ("Important & urgent", "In progress", "S2", "current" or "Backlog"). Person: names (new ones are added). Relation such as Epic: WS id or exact title. Date: YYYY-MM-DD. null clears a value.',
);
const pageRef = z.string().describe('The Page: its WS id (WS-12), its exact title, or its id.');

server.registerTool('workspace_overview', {
  title: 'Workspace overview',
  description: 'The Sections and their tables, Types, properties with their options, Sprints and people. Call this first.',
  annotations: { readOnlyHint: true },
}, run(() => ws.overview()));

server.registerTool('search_pages', {
  title: 'Search Pages',
  description: 'Find Pages by title words or WS id. Returns each Page with its Types and properties.',
  inputSchema: { query: z.string().describe('Words from the title, or a WS id like WS-12. Empty: the most recently edited.') },
  annotations: { readOnlyHint: true },
}, ({ query }) => run(() => ws.search(query))());

server.registerTool('get_page', {
  title: 'Read a Page',
  description: 'One Page: properties, its content as Markdown, and the Pages that link to it.',
  inputSchema: { page: pageRef },
  annotations: { readOnlyHint: true },
}, ({ page }) => run(() => ws.getPage(page))());

server.registerTool('list_section', {
  title: 'List a Section',
  description: 'The tables of a Section with their rows: e.g. "Action items" (one table per Eisenhower quadrant), "Backlog" (Epics; Stories in no Sprint), "Sprints" (each Sprint\'s Stories), "Documentation", "Meetings", "Manuals".',
  inputSchema: {
    section: z.string().describe('Section title, e.g. "Action items".'),
    include_done: z.boolean().optional().describe('Also list done items (hidden by default).'),
  },
  annotations: { readOnlyHint: true },
}, ({ section, include_done }) => run(() => ws.listSection(section, include_done))());

server.registerTool('create_page', {
  title: 'Create a Page',
  description: 'Add a Page: an action item, a Story or Epic (they get a WS id), a document, meeting notes, a manual. It shows in the matching Section at once.',
  inputSchema: {
    title: z.string(),
    type: z.union([z.string(), z.array(z.string())]).optional().describe('Type name(s): Document, Meeting, Manual, Action item, Epic, Story.'),
    properties: props.optional(),
    content: z.string().optional().describe('The body as Markdown: headings, lists, - [ ] checkboxes, > quotes, ``` code. [[WS-12]] or [[Exact title]] links another Page.'),
    parent: z.string().optional().describe('Make it a Sub-page of this Page (WS id or exact title).'),
  },
}, (input) => run(() => ws.createPage(input))());

server.registerTool('update_page', {
  title: 'Update a Page',
  description: 'Change a Page: title, Types, properties (e.g. Status, Sprint, Eisenhower priority, Points, Epic), or its content (append by default, or replace).',
  inputSchema: {
    page: pageRef,
    title: z.string().optional(),
    add_types: z.array(z.string()).optional(),
    remove_types: z.array(z.string()).optional(),
    properties: props.optional(),
    content: z.string().optional().describe('Markdown to add to the body (see create_page).'),
    content_mode: z.enum(['append', 'replace']).optional().describe('append (default) adds below what is there; replace rewrites the whole body.'),
  },
}, (input) => run(() => ws.updatePage(input))());

server.registerTool('add_to_daily_work', {
  title: 'Add to Daily Work',
  description: "Write in the owner's running diary, Daily Work: the text goes under today's dd/mm/yyyy heading at the top (newest day first), after what is already written today.",
  inputSchema: { content: z.string().describe('Markdown, e.g. "- Reviewed the export\n- Planned [[WS-12]]".') },
}, ({ content }) => run(() => ws.addToDailyWork(content))());

server.registerTool('move_to_trash', {
  title: 'Move a Page to Trash',
  description: 'Move a Page to Trash. It can be restored from Trash in the app for 30 days. Only when the owner asked to delete it.',
  inputSchema: { page: pageRef },
  annotations: { destructiveHint: true },
}, ({ page }) => run(() => ws.trash(page))());

server.registerTool('create_sprint', {
  title: 'Create a Sprint',
  description: 'Add a Sprint. It may not overlap another. Ends two weeks after it starts unless ends_on is given.',
  inputSchema: {
    name: z.string().describe('e.g. "S4"'),
    starts_on: z.string().describe('YYYY-MM-DD'),
    ends_on: z.string().optional().describe('YYYY-MM-DD, inclusive'),
  },
}, (input) => run(() => ws.createSprint(input))());

await server.connect(new StdioServerTransport());
