// The Page body: BlockNote with an @ menu that links other Pages (these links feed "Linked from").
import { useEffect, useRef } from 'react';
import { BlockNoteSchema, defaultInlineContentSpecs } from '@blocknote/core';
import { createReactInlineContentSpec, SuggestionMenuController, useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import { visibleId } from '../../core/git.ts';
import { api } from '../api.ts';
import { PageLink, rememberTitle } from './Cell.tsx';

const PageMention = createReactInlineContentSpec(
  { type: 'pageMention', propSchema: { pageId: { default: '' } }, content: 'none' },
  { render: ({ inlineContent }) => <span className="mention"><PageLink id={inlineContent.props.pageId} /></span> },
);

const schema = BlockNoteSchema.create({ inlineContentSpecs: { ...defaultInlineContentSpecs, pageMention: PageMention } });

export function Editor({ pageId, initial, theme, onSave }: { pageId: string; initial: unknown; theme: 'dark' | 'light'; onSave: (body: unknown) => void }) {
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

  // Save after a short pause, and on leaving the Page.
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
      onSave(latest.current);
    }
  }, [pageId]);

  return (
    <BlockNoteView
      editor={editor}
      theme={theme}
      onChange={() => {
        latest.current = editor.document;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          timer.current = null;
          onSave(latest.current);
        }, 500);
      }}
    >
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
  );
}
