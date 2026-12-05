import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import { api, type Bootstrap } from './api.ts';
import { useWs, WsProvider } from './state.tsx';
import { Sidebar, Tabs } from './components/Shell.tsx';
import { SearchDialog } from './components/Search.tsx';
import { SectionPage } from './components/SectionPage.tsx';
import { PageView } from './components/PageView.tsx';
import { SettingsPage, TrashPage } from './components/Admin.tsx';
import { HomePage } from './components/Home.tsx';
import { EndedSprintOffer, SprintsPage } from './components/Sprints.tsx';

function Screen() {
  const { boot, current } = useWs();
  if (current === 'home') return <HomePage />;
  if (current === 'settings') return <SettingsPage />;
  if (current === 'trash') return <TrashPage />;
  const section = boot.sections.find((s) => s.id === current);
  if (section?.id === 'sec-sprints') return <SprintsPage section={section} />;
  return section ? <SectionPage key={section.id} section={section} /> : <PageView key={current} id={current} />;
}

function OfferBar() {
  const { current } = useWs();
  if (current === 'sec-sprints') return null;
  return <div className="offerbar"><EndedSprintOffer /></div>;
}

function App() {
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.bootstrap().then(setBoot).catch((e: Error) => setError(e.message)); }, []);
  if (error) return <p className="error" style={{ padding: 40 }}>The Workspace server isn't answering ({error}). Start it with <code>npm run dev</code>.</p>;
  if (!boot) return null;
  return (
    <WsProvider boot={boot}>
      <div className="app">
        <Sidebar />
        <main className="main">
          <Tabs />
          <div className="scroll">
            <OfferBar />
            <Screen />
          </div>
        </main>
      </div>
      <SearchDialog />
    </WsProvider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
