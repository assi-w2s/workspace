// A Page body: BlockNote with
//  - @ to link another Page (these links feed "Linked from"),
//  - /Page to insert a Sub-page (a new Page, no Type, shown as a link),
//  - in a Section, /Table view to insert a View block.
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { BlockNoteSchema, type BlockNoteEditor, createExtension, defaultBlockSpecs, defaultInlineContentSpecs, filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from '@blocknote/core';
import { SuggestionMenu } from '@blocknote/core/extensions';
import { createReactBlockSpec, createReactInlineContentSpec, getDefaultReactSlashMenuItems, SuggestionMenuController, useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import { FileText, Table } from '@phosphor-icons/react';
import { visibleId } from '../../core/git.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { PageLink, rememberTitle } from './Cell.tsx';

/** What a View block needs from the Section around it. */
export interface SectionCtx { sectionId: string; renderView: (viewId: string) => React.ReactNode }
export const SectionContext = createContext<SectionCtx | null>(null);

const PageMention = createReactInlineContentSpec(
  { type: 'pageMention', propSchema: { pageId: { default: '' } }, content: 'none' },
  { render: ({ inlineContent }) => <span className="mention"><PageLink id={inlineContent.props.pageId} /></span> },
);

const SubPage = createReactBlockSpec(
  { type: 'subpage', propSchema: { pageId: { default: '' } }, content: 'none' },
  { render: ({ block }) => (
    <div className="subpage" contentEditable={false}>
      <FileText size={16} aria-hidden="true" />
      <PageLink id={block.props.pageId} />
    </div>
  ) },
);

function ViewBlockBody({ viewId }: { viewId: string }) {
  const ctx = useContext(SectionContext);
  if (!ctx) return <p className="dim">This table belongs in a Section.</p>;
  return <>{ctx.renderView(viewId)}</>;
}

/** Holds a View inside the editor. The editor must not treat clicks and keys in the table as its own. */
function ViewBlockFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    // Native listener: the editor listens natively above us, before React's handlers run.
    const stop = (e: Event) => e.stopPropagation();
    el.addEventListener('mousedown', stop);
    return () => el.removeEventListener('mousedown', stop);
  }, []);
  return (
    <div ref={ref} className="viewblock" contentEditable={false} onPaste={(e) => e.stopPropagation()}
      // Keys stay in the table, except on a drag handle (the drag library listens on the window).
      onKeyDown={(e) => { if (!(e.target as HTMLElement).closest('[aria-roledescription="sortable"]')) e.stopPropagation(); }}>
      {children}
    </div>
  );
}

const ViewBlock = createReactBlockSpec(
  { type: 'view', propSchema: { viewId: { default: '' } }, content: 'none' },
  { render: ({ block }) => <ViewBlockFrame><ViewBlockBody viewId={block.props.viewId} /></ViewBlockFrame> },
);

// Shortcuts as in Notion: "> " starts a toggle list, a quotation mark and a space start a quote.
const quote = {
  ...defaultBlockSpecs.quote,
  extensions: [createExtension({
    key: 'quote-block-shortcuts',
    keyboardShortcuts: {
      'Mod-Alt-q': ({ editor }) => {
        const b = editor.getTextCursorPosition().block;
        if (editor.schema.blockSchema[b.type].content !== 'inline') return false;
        editor.updateBlock(b, { type: 'quote', props: {} });
        return true;
      },
    },
    inputRules: [{ find: /^\p{Quotation_Mark}\s$/u, replace: () => ({ type: 'quote', props: {} }) }],
  })],
};
const toggleListItem = {
  ...defaultBlockSpecs.toggleListItem,
  extensions: [
    ...(defaultBlockSpecs.toggleListItem.extensions ?? []),
    createExtension({ key: 'toggle-block-shortcut', inputRules: [{ find: /^>\s$/, replace: () => ({ type: 'toggleListItem', props: {} }) }] }),
  ],
};

const schema = BlockNoteSchema.create({
  blockSpecs: { ...defaultBlockSpecs, quote, toggleListItem, subpage: SubPage(), view: ViewBlock() },
  inlineContentSpecs: { ...defaultInlineContentSpecs, pageMention: PageMention },
});

export type EditorHandle = BlockNoteEditor<typeof schema.blockSchema, typeof schema.inlineContentSchema, typeof schema.styleSchema>;

export function Editor({ pageId, initial, onSave, section = false, onReady }: {
  pageId: string; initial: unknown; onSave: (body: unknown) => void; section?: boolean;
  /** Gets the editor once it exists (Daily Work uses it to jump to the end and add today's heading). */
  onReady?: (editor: EditorHandle) => void;
}) {
  const { boot, reload } = useWs();
  const editor = useCreateBlockNote(
    {
      schema,
      initialContent: Array.isArray(initial) && initial.length ? (initial as never) : undefined,
      uploadFile: (file: File) => api.uploadImage(file),
    },
    [pageId],
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<unknown>(null);
  useEffect(() => { onReady?.(editor); }, [editor]);

  // Save after a short pause, and on leaving the Page.
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
      onSave(latest.current);
    }
  }, [pageId]);

  const slashItems = (query: string) => {
    const custom = [
      {
        title: 'Page',
        subtext: 'A Sub-page, shown here as a link',
        aliases: ['subpage', 'sub-page', 'page'],
        group: 'Workspace',
        icon: <FileText size={18} />,
        onItemClick: async () => {
          const p = await api.create({ title: 'Untitled', parentId: pageId });
          rememberTitle(p);
          insertOrUpdateBlockForSlashMenu(editor, { type: 'subpage', props: { pageId: p.id } });
        },
      },
      ...(section ? [{
        title: 'Table view',
        subtext: 'A View of the Database: filter, sort, columns',
        aliases: ['view', 'table', 'database'],
        group: 'Workspace',
        icon: <Table size={18} />,
        onItemClick: async () => {
          const v = await api.newView({
            sectionId: pageId, name: 'New view', filter: [], sort: [{ field: 'last_edited', dir: 'desc' }],
            columns: [{ field: 'title' }, { field: 'type' }, { field: 'last_edited' }],
          });
          await reload();
          insertOrUpdateBlockForSlashMenu(editor, { type: 'view', props: { viewId: v.id } });
        },
      }] : []),
    ];
    return filterSuggestionItems([...getDefaultReactSlashMenuItems(editor), ...custom], query);
  };

  return (
    <div className="editor" onKeyDownCapture={(e) => enterPastEmptyMenu(e, editor)}>
    <BlockNoteView
      editor={editor}
      theme={boot.settings.theme ?? 'dark'}
      slashMenu={false}
      onChange={() => {
        latest.current = editor.document;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          timer.current = null;
          onSave(latest.current);
        }, 500);
      }}
    >
      <SuggestionMenuController triggerCharacter="/" shouldOpen={slashAtWordStart} getItems={async (q) => slashItems(q)} />
      <SuggestionMenuController
        triggerCharacter="@"
        getItems={async (query) => {
          const hits = (await api.search(query)).filter((p) => p.id !== pageId).slice(0, 8);
          return hits.map((p) => {
            rememberTitle(p);
            return {
              title: p.title || 'Untitled',
              subtext: p.number !== null ? visibleId(p.number) : undefined,
              onItemClick: () => editor.insertInlineContent([{ type: 'pageMention', props: { pageId: p.id } }, ' ']),
            };
          });
        }}
      />
    </BlockNoteView>
    </div>
  );
}

/** "/" opens the menu only at the start of a line or after a space, as in Notion: "30/07/2025" is just text. */
const slashAtWordStart = (tr: { selection: { $from: { parent: { type: { isInGroup: (g: string) => boolean }; textBetween: (a: number, b: number) => string }; parentOffset: number } } }) => {
  const $f = tr.selection.$from;
  if ($f.parent.type.isInGroup('tableContent')) return false;
  const before = $f.parentOffset ? $f.parent.textBetween($f.parentOffset - 1, $f.parentOffset) : '';
  return before === '' || /\s/.test(before);
};

/** With the "/" menu open and nothing matching, Enter closes it and does what Enter does (a new line). */
function enterPastEmptyMenu(e: React.KeyboardEvent, editor: EditorHandle) {
  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
  const menu = document.getElementById('bn-suggestion-menu');
  if (!menu || menu.querySelector('[id^="bn-suggestion-menu-item-"]')) return;
  e.preventDefault();
  e.stopPropagation();
  editor.getExtension(SuggestionMenu)?.closeMenu();
  const view = editor.prosemirrorView;
  if (!view) return;
  const ev = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', shiftKey: e.shiftKey, bubbles: true, cancelable: true });
  view.someProp('handleKeyDown', (f) => f(view, ev));
}
