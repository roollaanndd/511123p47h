// Halaman contoh: layar game Apps Mitra yang sama, tanpa aplikasi di sekelilingnya.
import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import '../src/styles/portal-modernization.css';
import '../src/styles/sp-clear.css';
import '../src/styles/agent-glass.css';
import '../src/styles/nav-patterns.css';
import '../src/styles/agent-terrace.css';
import '../src/styles/agent-dna.css';
import '../src/styles/agent-light.css';
import '../src/styles/agent-clean.css';
import '../src/styles/agent-bukit.css';
import '../src/styles/agent-nav.css';
import '../src/styles/agent-icons.css';
import '../src/styles/agent-game.css';
import '../src/styles/agent-game-board.css';
import '../src/styles/agent-game-ringan.css';
import { OverlayScope } from '../components/ui';
import { AgTopBar } from '../components/agent/ui/shell';
import { AgFocusBarProvider, type AgFocusBarState } from '../components/agent/ui/focusBar';
import AgentGame, { type GameOpening } from '../components/agent/game/AgentGame';
import type { AgentGameId } from '../components/agent/game/registry';

// Apps Mitra tampil terang kecuali mitra memilih gelap di Profil.
if (location.search.includes('gelap')) document.documentElement.classList.add('dark');
// Di bingkai pratinjau, tautan ke WhatsApp hanya bisa dibuka lewat <a>.
window.open = ((url?: string | URL) => { const a = document.createElement('a'); a.href = String(url ?? ''); a.target = '_blank'; a.rel = 'noopener'; a.click(); return null; }) as typeof window.open;
const GAMES = ['kuis', 'beda', 'kata', 'tumpuk', 'catur', 'tegel', 'ular', 'congklak'];
const fromHash = (): AgentGameId | null => { const id = location.hash.slice(1); return GAMES.includes(id) ? (id as AgentGameId) : null; };

const App: React.FC = () => {
  const [game, setGame] = useState<AgentGameId | null>(fromHash);
  const [opening, setOpening] = useState<GameOpening | null>(null);
  const [bar, setBar] = useState<AgFocusBarState | null>(null);
  const open = useCallback((id: AgentGameId, how?: GameOpening) => { window.scrollTo(0, 0); requestAnimationFrame(() => requestAnimationFrame(() => { setOpening(how ?? null); setGame(id); })); }, []);
  const exit = useCallback(() => { setGame(null); window.scrollTo(0, 0); }, []);
  useEffect(() => { try { history.replaceState(null, '', game ? `#${game}` : '#'); } catch { /* halaman dibingkai */ } }, [game]);
  const look = 'sp-modern-app sp-agent-premium ag-app font-sans text-ds-ink dark:text-ds-dk-ink';
  return (
    <OverlayScope className={look}>
      <div data-screen={game ? `game-${game}` : 'game'} className={`${look} min-h-screen`}>
        <div aria-hidden className="ag-stage-backdrop" data-screen={game ? `game-${game}` : 'game'} data-part="siang" />
        <AgTopBar
          eyebrow={bar?.eyebrow ?? 'Contoh untuk dicoba'} title={bar?.title ?? 'Game'} initial="S" unreadCount={0} heroStage
          onAvatarClick={() => undefined} labels={{ notifications: 'Notifikasi', profile: 'Akun' }}
          leading={game ? { kind: 'back', label: 'Kembali', onPress: bar?.onBack ?? exit } : undefined}
        />
        <main className="relative z-10 min-h-screen nav-push-layer pb-12" data-focus style={{ paddingTop: 'calc(4rem + env(safe-area-inset-top, 0px))' }}>
          <div key={game ?? 'daftar'} className="ag-screen">
            <AgFocusBarProvider onChange={setBar}>
              <AgentGame agentId="contoh" game={game} onOpenGame={open} onExit={exit} news={null} onOpenNews={() => undefined} onDismissNews={() => undefined} opening={opening} onOpened={() => setOpening(null)} />
            </AgFocusBarProvider>
          </div>
        </main>
      </div>
    </OverlayScope>
  );
};
createRoot(document.getElementById('root')!).render(<App />);
