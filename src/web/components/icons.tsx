import { useEffect } from 'react';
import {
  BookOpen, CalendarBlank, CheckSquare, FileText, Gear, House, ListBullets, NotePencil, Pulse, Stack, Trash, type Icon,
} from '@phosphor-icons/react';

const byName: Record<string, Icon> = {
  file: FileText,
  calendar: CalendarBlank,
  book: BookOpen,
  'check-square': CheckSquare,
  list: ListBullets,
  pulse: Pulse,
  stack: Stack,
  gear: Gear,
  trash: Trash,
  home: House,
  diary: NotePencil,
};

export function NamedIcon({ name, size = 16 }: { name?: string; size?: number }) {
  const C = (name && byName[name]) || FileText;
  return <C size={size} aria-hidden="true" />;
}

/** Each Section icon has its own hue, so the sidebar reads at a glance. */
const HUE: Record<string, string> = {
  file: 'blue', calendar: 'violet', book: 'amber', 'check-square': 'coral', list: 'lime', pulse: 'teal', stack: 'pink', home: 'lime', diary: 'pink',
};

export const hueOf = (name?: string): string => (name && HUE[name]) || 'blue';

export function SectionIcon({ name, big = false }: { name?: string; big?: boolean }) {
  const hue = hueOf(name);
  return (
    <span className={`ico${big ? ' big' : ''}`} style={{ ['--hue' as string]: `var(--h-${hue})` }} aria-hidden="true">
      <NamedIcon name={name} size={big ? 22 : 15} />
    </span>
  );
}

/** The page's glow takes its Section's hue while it is on screen. */
export function usePageHue(name?: string): void {
  const hue = (name && HUE[name]) || 'lime';
  useEffect(() => {
    document.documentElement.style.setProperty('--page-hue', `var(--h-${hue})`);
    return () => { document.documentElement.style.removeProperty('--page-hue'); };
  }, [hue]);
}
