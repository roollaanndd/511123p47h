// Daftar game (#game), dibuka dari ikon "Game" di Beranda: semua game, permainan
// yang masih jalan dengan rekan, dan tempat menempel tautan giliran.
import React, { useState } from 'react';
import { useFocusBar } from '../ui/focusBar';
import BukitHero from '../ui/BukitHero';
import { AgBottomSheet, AgButton } from '../ui/kit';
import type { GameNews, GameOpening } from './AgentGame';
import { GAME_NAMES, readMatch, readPastedTurn, type LinkGameId, type Match } from './link';
import { loadMatches, loadTameng, saveMatch } from './progress';
import { AGENT_GAMES, type AgentGameId } from './registry';
import { Art, Line, NewsBar } from './shared';

/** Keterangan pendek permainan yang tersimpan. */
function progressLine(match: Match): { text: string; mine: boolean } {
  const reading = readMatch(match.text);
  const where = `langkah ke-${(reading?.steps.length ?? 0) + 1}`;
  if (match.mode !== 'link') return { text: `Lanjut, ${where}`, mine: true };
  if (reading?.over) return { text: 'Selesai, lihat hasilnya', mine: false };
  if (reading?.turn === match.me) return { text: `Giliran Anda, ${where}`, mine: true };
  return { text: match.sent ? 'Menunggu balasan rekan' : 'Belum dikirim ke rekan', mine: !match.sent };
}

const GameHub: React.FC<{
  agentId: string;
  news: GameNews | null;
  onOpenNews: () => void;
  onDismissNews: () => void;
  onOpenGame: (game: AgentGameId, opening?: GameOpening) => void;
}> = ({ agentId, news, onOpenNews, onDismissNews, onOpenGame }) => {
  const [saved] = useState(() => ({ tameng: loadTameng(agentId), catur: loadMatches(agentId, 'catur') }));
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [wrong, setWrong] = useState(false);
  useFocusBar({ title: 'Game', hero: true });

  const resume = (game: AgentGameId): string => {
    if (game === 'tameng') return saved.tameng.trip ? `Lanjut, skor ${saved.tameng.trip.score.toLocaleString('id-ID')}` : '';
    const local = saved[game].find(m => m.mode !== 'link');
    return local ? progressLine(local).text : '';
  };
  const linked = saved.catur.filter(m => m.mode === 'link').map(match => ({ game: 'catur' as const, match, ...progressLine(match) }));

  /** Layar game membuka permainan yang tersimpan paling atas. */
  const openMatch = (game: LinkGameId, match: Match) => { saveMatch(agentId, game, match); onOpenGame(game); };
  const openGame = (game: AgentGameId) => {
    if (game === 'tameng') { onOpenGame(game); return; }
    const local = saved[game].find(m => m.mode !== 'link');
    if (local) openMatch(game, local); else onOpenGame(game, 'baru');
  };
  const openPasted = () => {
    const link = readPastedTurn(pasted);
    if (!link) { setWrong(true); return; }
    setPasting(false);
    onOpenGame(link.game, link);
  };

  return (
    <div className="agm-hub">
      <BukitHero
        part="siang" label="Game" edge={1}
        scene={(
          <div className="agm-hubscene" aria-hidden="true">
            <span className="agm-orb" /><i /><i /><i />
            <Art name="mobil-putih" width={420} height={240} /><Art name="tameng" width={264} height={288} /><Art name="catur-putih-n" width={180} height={180} /><Art name="catur-hijau-k" width={180} height={180} />
          </div>
        )}
      >
        <p className="agm-hub__lead">Hiburan sebentar di sela pekerjaan.</p>
      </BukitHero>
      <NewsBar news={news} onOpen={onOpenNews} onDismiss={onDismissNews} />

      <div className="agm-hub__list">
        {AGENT_GAMES.map((g, i) => (
          <button key={g.id} type="button" className="agm-cover ag-press ag-rise" style={{ ['--i' as string]: i }} onClick={() => openGame(g.id)}>
            <Art name={`sampul-${g.id}`} width={900} height={554} />
            <span>
              <b>{g.name}</b>
              <small>{g.pitch}</small>
              {resume(g.id) ? <em>{resume(g.id)}</em> : <small className="agm-cover__meta">{g.meta}</small>}
            </span>
          </button>
        ))}

        <h2>Main dengan rekan</h2>
        <div className="agm-rows">
          {linked.map(({ game, match, text, mine }) => (
            <button key={match.id} type="button" className="ag-press" onClick={() => openMatch(game, match)}>
              <Art name={`catur-${match.me === 0 ? 'putih' : 'hijau'}-n`} width={180} height={180} />
              <span><b>{GAME_NAMES[game]}</b><small data-mine={mine || undefined}>{text}</small></span>
            </button>
          ))}
          <button type="button" className="ag-press" onClick={() => { setPasted(''); setWrong(false); setPasting(true); }}>
            <span className="agm-rows__icon"><Line name="paste" size={24} /></span>
            <span><b>Tempel tautan giliran</b><small>Kalau tautan dari WhatsApp tidak terbuka di aplikasi ini</small></span>
          </button>
        </div>
        <p className="agm-hub__foot">Tanpa hadiah uang, koin, atau komisi. Nama Anda tidak ikut di tautannya.</p>
      </div>

      <AgBottomSheet open={pasting} onClose={() => setPasting(false)} title="Tempel tautan giliran">
        <form onSubmit={e => { e.preventDefault(); openPasted(); }}>
          <label className="agm-paste">
            <span>Tempel pesan dari rekan di sini</span>
            <textarea rows={3} value={pasted} autoComplete="off" spellCheck={false} aria-invalid={wrong || undefined} aria-describedby={wrong ? 'agm-paste-wrong' : undefined} onChange={e => { setPasted(e.target.value); setWrong(false); }} />
          </label>
          {wrong && <p id="agm-paste-wrong" role="alert" className="agm-paste__wrong">Tautan gilirannya tidak ada di teks itu. Salin seluruh pesannya dari WhatsApp.</p>}
          <div className="agm-sheet__actions"><AgButton type="submit" disabled={pasted.trim() === ''}>Buka giliran</AgButton></div>
        </form>
      </AgBottomSheet>
    </div>
  );
};

export default GameHub;
