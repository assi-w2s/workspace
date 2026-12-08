// "Are you sure?" before anything is deleted: a small centred dialog, Cancel focused, Esc cancels.
// Used as `if (!(await confirm({...}))) return;`
import { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Trash, Warning } from '@phosphor-icons/react';

export interface ConfirmOptions {
  title: string;
  body: string;
  action: string; // the confirm button: "Move to Trash", "Delete"
  permanent?: boolean; // can't be undone: a warning icon instead of the bin
}

export function confirm(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const back = document.activeElement as HTMLElement | null;
    let closed = false;
    const done = (ok: boolean) => {
      if (closed) return;
      closed = true;
      // Unmount after this event: unmounting a root from inside its own handler can leave its listeners behind
      // (a hidden dialog that kept swallowing Escape).
      host.style.display = 'none';
      setTimeout(() => { root.unmount(); host.remove(); });
      back?.focus?.();
      resolve(ok);
    };
    root.render(<ConfirmDialog {...opts} onDone={done} />);
  });
}

function ConfirmDialog({ title, body, action, permanent, onDone }: ConfirmOptions & { onDone: (ok: boolean) => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    cancel.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onDone(false); }
      // Keep Tab inside the dialog.
      if (e.key === 'Tab' && box.current) {
        const f = box.current.querySelectorAll<HTMLElement>('button');
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [onDone]);
  const Icon = permanent ? Warning : Trash;
  return (
    <div className="confirm-bg" onMouseDown={(e) => e.target === e.currentTarget && onDone(false)}>
      <div ref={box} className="confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body">
        <span className="confirm-icon" aria-hidden="true"><Icon size={22} weight="duotone" /></span>
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-body">{body}</p>
        <div className="confirm-actions">
          <button ref={cancel} className="btn" onClick={() => onDone(false)}>Cancel</button>
          <button className="btn danger" onClick={() => onDone(true)}>{action}</button>
        </div>
      </div>
    </div>
  );
}
