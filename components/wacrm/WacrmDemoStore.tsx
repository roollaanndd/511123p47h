// State demo Pathy Coll: hanya di memori tab ini (tidak ke localStorage,
// tidak ke server). Menutup tab = kembali ke data contoh awal.
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { DebtorRecord } from '../../services/wacrmCollectionImport';
import { DEFAULT_TEMPLATES, type MessageTemplate, type ReminderStage } from '../../services/wacrmCollectionMessages';
import { buildDemoDebtors, buildDemoReplies, type DebtorStatus, type DemoDebtor, type DemoReply } from './demoData';

export interface SimulatedSend {
  id: string;
  debtorId: string;
  stage: ReminderStage;
  at: string;
  body: string;
  /** Status simulasi agar laporan punya bentuk; bukan data dari Meta. */
  status: 'queued' | 'delivered' | 'read';
}

interface Store {
  today: Date;
  debtors: DemoDebtor[];
  replies: DemoReply[];
  templates: MessageTemplate[];
  sends: SimulatedSend[];
  addImported: (records: DebtorRecord[]) => { added: number; updated: number };
  setStatus: (debtorId: string, status: DebtorStatus, promiseDate?: string) => void;
  updateTemplate: (id: string, body: string) => void;
  resetTemplate: (id: string) => void;
  simulateSends: (items: Array<{ debtorId: string; stage: ReminderStage; body: string }>) => number;
  resetDemo: () => void;
}

const Ctx = createContext<Store | null>(null);

export const WacrmDemoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [today] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const [debtors, setDebtors] = useState<DemoDebtor[]>(() => buildDemoDebtors(today));
  // Balasan contoh. Tahap produksi: diisi dari webhook WACRM (pesan masuk).
  const [replies, setReplies] = useState<DemoReply[]>(() => buildDemoReplies(buildDemoDebtors(today), new Date()));
  const [templates, setTemplates] = useState<MessageTemplate[]>(DEFAULT_TEMPLATES);
  const [sends, setSends] = useState<SimulatedSend[]>([]);

  const addImported = useCallback((records: DebtorRecord[]) => {
    const known = new Set(debtors.map((d) => d.contractNo));
    const updated = records.filter((r) => known.has(r.contractNo)).length;
    setDebtors((prev) => {
      const byContract = new Map(prev.map((d) => [d.contractNo, d]));
      for (const r of records) {
        const existing = byContract.get(r.contractNo);
        byContract.set(r.contractNo, existing
          ? { ...existing, ...r }
          : { ...r, id: `imp-${r.contractNo}`, status: 'open', source: 'import' });
      }
      return Array.from(byContract.values());
    });
    return { added: records.length - updated, updated };
  }, [debtors]);

  const setStatus = useCallback((debtorId: string, status: DebtorStatus, promiseDate?: string) => {
    setDebtors((prev) => prev.map((d) => (d.id === debtorId ? { ...d, status, promiseDate: promiseDate ?? d.promiseDate } : d)));
  }, []);

  const updateTemplate = useCallback((id: string, body: string) => {
    setTemplates((prev) => prev.map((t) => (t.id === id ? { ...t, body } : t)));
  }, []);

  const resetTemplate = useCallback((id: string) => {
    const original = DEFAULT_TEMPLATES.find((t) => t.id === id);
    if (original) setTemplates((prev) => prev.map((t) => (t.id === id ? original : t)));
  }, []);

  const simulateSends = useCallback((items: Array<{ debtorId: string; stage: ReminderStage; body: string }>) => {
    const now = Date.now();
    const next: SimulatedSend[] = items.map((it, i) => ({
      id: `sim-${now}-${i}`,
      debtorId: it.debtorId,
      stage: it.stage,
      body: it.body,
      at: new Date(now + i * 1000).toISOString(),
      // Pola tetap supaya laporan demo konsisten: 2 dari 3 dibaca.
      status: i % 3 === 2 ? 'delivered' : 'read',
    }));
    setSends((prev) => [...next, ...prev]);
    return next.length;
  }, []);

  const resetDemo = useCallback(() => {
    const fresh = buildDemoDebtors(today);
    setDebtors(fresh);
    setReplies(buildDemoReplies(fresh, new Date()));
    setTemplates(DEFAULT_TEMPLATES);
    setSends([]);
  }, [today]);

  const value = useMemo<Store>(() => ({
    today, debtors, replies, templates, sends,
    addImported, setStatus, updateTemplate, resetTemplate, simulateSends, resetDemo,
  }), [today, debtors, replies, templates, sends, addImported, setStatus, updateTemplate, resetTemplate, simulateSends, resetDemo]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export function useWacrmDemo(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useWacrmDemo dipakai di luar WacrmDemoProvider');
  return s;
}
