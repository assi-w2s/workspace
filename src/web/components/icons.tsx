import {
  BookOpen, CalendarBlank, CheckSquare, FileText, Gear, ListBullets, Pulse, Stack, Trash, type Icon,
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
};

export function NamedIcon({ name, size = 16 }: { name?: string; size?: number }) {
  const C = (name && byName[name]) || FileText;
  return <C size={size} aria-hidden="true" />;
}
