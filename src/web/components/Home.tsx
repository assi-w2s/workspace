// Home: a card for every Section (open items, the current Sprint), then what was edited lately.
import { useEffect, useState } from 'react';
import { ArrowRight, Fire } from '@phosphor-icons/react';
import { visibleId } from '../../core/git.ts';
import { DAILY_WORK } from '../../core/model.ts';
import { api, type Home } from '../api.ts';
import { useWs } from '../state.tsx';
import { formatDate, rememberTitle, today } from './Cell.tsx';
import { hueOf, SectionIcon, usePageHue } from './icons.tsx';

const ABOUT: Record<string, { what: string; one: string; many: string }> = {
  'sec-docs': { what: 'Docs, specs and notes', one: 'document', many: 'documents' },
  'sec-meetings': { what: 'Notes from meetings', one: 'meeting', many: 'meetings' },
  'sec-manuals': { what: 'How-tos and references', one: 'manual', many: 'manuals' },
  'sec-actions': { what: 'What needs doing, by priority', one: 'open item', many: 'open items' },
  'sec-backlog': { what: 'Stories waiting for a Sprint', one: 'story', many: 'stories' },
  'sec-sprints': { what: 'Two-week cycles of Stories', one: 'story to go', many: 'stories to go' },
};

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function HomePage() {
  const { boot, open } = useWs();
  const [home, setHome] = useState<Home | null>(null);
  usePageHue('home');
  useEffect(() => {
    const load = () => api.home(today()).then((h) => { h.recent.forEach(rememberTitle); setHome(h); });
    load();
    window.addEventListener('ws:changed', load);
    return () => window.removeEventListener('ws:changed', load);
  }, [boot.sections]);
  const typeName = (id: string) => boot.types.find((t) => t.id === id)?.name ?? id;
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="content home">
      <header className="home-head">
        <p className="home-date">{date}</p>
        <h1 className="title">{greeting()}</h1>
      </header>

      <section className="cards" aria-label="Sections">
        {byHomeOrder(boot.sections).map((s) => {
          if (s === DAILY_WORK) {
            const d = home?.daily;
            return (
              <button key={DAILY_WORK} className="card diary" style={{ ['--hue' as string]: 'var(--h-pink)' }} onClick={(e) => open(DAILY_WORK, { newTab: e.metaKey })}>
                <span className="card-top"><SectionIcon name="diary" big /></span>
                <span className="card-title">Daily Work</span>
                <span className="card-what">{d?.last ? <q>{d.last}</q> : 'Your running diary'}</span>
                <span className="card-foot">
                  <span className="faint">{d?.last ? `Written ${whenWritten(d.updatedAt)}` : 'Start today’s notes'}</span>
                  <ArrowRight className="card-go" size={15} aria-hidden="true" />
                </span>
              </button>
            );
          }
          const icon = typeof s.props.icon === 'string' ? s.props.icon : undefined;
          const about = ABOUT[s.id] ?? { what: 'Your Section', one: 'page', many: 'pages' };
          const n = home?.sections.find((x) => x.id === s.id)?.count;
          const sprint = s.id === 'sec-sprints' ? home?.sprint : undefined;
          return (
            <button key={s.id} className="card" style={{ ['--hue' as string]: `var(--h-${hueOf(icon)})` }}
              onClick={(e) => open(s.id, { newTab: e.metaKey })}>
              <span className="card-top">
                <SectionIcon name={icon} big />
                <span className={`card-n${n === 0 ? ' zero' : ''}`} aria-hidden={n === undefined}>{n ?? ''}</span>
              </span>
              <span className="card-title">{s.title || 'Untitled'}</span>
              <span className="card-what">{about.what}</span>
              <span className="card-foot">
                {s.id === 'sec-sprints' ? (
                  sprint ? (
                    <span className="sprint-line">
                      <span><strong>{sprint.name}</strong> · {sprint.daysLeft === 1 ? 'last day' : `${sprint.daysLeft} days left`}</span>
                      <span className="bar" role="progressbar" aria-label={`${sprint.name} progress`} aria-valuemin={0} aria-valuemax={100}
                        aria-valuenow={progress(sprint)}><i style={{ width: `${progress(sprint)}%` }} /></span>
                      <span className="faint">{sprint.points ? `${sprint.pointsDone} of ${sprint.points} points` : `${sprint.done} of ${sprint.stories} stories`} done</span>
                    </span>
                  ) : <span className="faint">No Sprint running</span>
                ) : (
                  <span className="faint">{n === undefined ? ' ' : `${n} ${n === 1 ? about.one : about.many}`}</span>
                )}
                {s.id === 'sec-actions' && !!home?.urgent && (
                  <span className="hot"><Fire size={13} weight="fill" aria-hidden="true" />{home.urgent} urgent</span>
                )}
                <ArrowRight className="card-go" size={15} aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </section>

      {!!home?.recent.length && (
        <section className="recent" aria-label="Recently edited">
          <h2>Recently edited</h2>
          <ul>
            {home.recent.map((p) => (
              <li key={p.id}>
                <button onClick={(e) => open(p.id, { newTab: e.metaKey })}>
                  {p.number !== null && <span className="dim">{visibleId(p.number)}</span>}
                  <span className="recent-title">{p.title || 'Untitled'}</span>
                  <span className="pills">{p.types.map((t) => <span key={t} className="pill type">{typeName(t)}</span>)}</span>
                  <span className="dim recent-when">{formatDate(p.updatedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const progress = (s: NonNullable<Home['sprint']>) =>
  Math.round(100 * (s.points ? s.pointsDone / s.points : s.stories ? s.done / s.stories : 0));

/** "today at 14:20", "yesterday at 9:05", or a date. */
function whenWritten(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((new Date(new Date().toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return days === 0 ? `today at ${time}` : days === 1 ? `yesterday at ${time}` : formatDate(iso);
}

/** Home's order: Daily Work, Action items, Meetings, then Backlog, Sprints, Manuals; other Sections after, in sidebar order. */
const HOME_ORDER = [DAILY_WORK, 'sec-actions', 'sec-meetings', 'sec-backlog', 'sec-sprints', 'sec-manuals'];
function byHomeOrder<T extends { id: string }>(sections: T[]): (T | typeof DAILY_WORK)[] {
  const first = HOME_ORDER.map((id) => (id === DAILY_WORK ? DAILY_WORK : sections.find((s) => s.id === id))).filter((x): x is T | typeof DAILY_WORK => !!x);
  return [...first, ...sections.filter((s) => !HOME_ORDER.includes(s.id))];
}
