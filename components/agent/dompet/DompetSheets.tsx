// Lembar kecil di layar Dompet: rekening, koin, dan simulator (v2.77.0).
// Dulu ketiganya memanjangkan layar Komisi dan Tarik dana. Isinya sama.
import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { SpCoinLedger, SpCommission } from '../../../services/dbTypes';
import { getAgentCoinLedger } from '../../../services/supabaseService';
import { maskAccountNumber } from '../../../services/agentSecurity';
import { BANK_OPTIONS, accountKey, bankName, type SavedBankAccount } from '../../../services/agentBankAccounts';
import { effectiveCommissionRate, simulateCommission } from '../../../services/commissionSimulator';
import { formatIDR } from '../../car-wizard/WizardUI';
import { AgBottomSheet, AgButton, AgChip, AgEmpty, AgGlass, AgIcon, AgListSkeleton } from '../ui/kit';
import { NameMatchNote } from './NameMatchNote';
import type { Tr } from './DompetPanels';

/* ── Rekening pencairan ─────────────────────────────────────────────────── */
export const AccountsSheet: React.FC<{
  open: boolean; onClose: () => void; t: Tr;
  accounts: SavedBankAccount[];
  profileName?: string;
  onSave: (account: SavedBankAccount) => void;
  onDelete: (index: number) => void;
}> = ({ open, onClose, t, accounts, profileName, onSave, onDelete }) => {
  const [adding, setAdding] = useState(false);
  const [bank, setBank] = useState('');
  const [number, setNumber] = useState('');
  const [holder, setHolder] = useState('');
  const clear = () => { setBank(''); setNumber(''); setHolder(''); setAdding(false); };
  useEffect(() => { if (!open) clear(); }, [open]);
  const form = adding || accounts.length === 0;
  const ready = Boolean(bank) && number.trim().length >= 6 && holder.trim().length >= 2;
  return (
    <AgBottomSheet open={open} onClose={onClose} title={t('Payout account', 'Rekening pencairan')} subtitle={t('Saved on this phone', 'Tersimpan di HP ini')}>
      <div className="space-y-3">
        {accounts.length > 0 && (
          <AgGlass className="overflow-hidden">
            {accounts.map((acc, i) => (
              <div key={accountKey(acc)} className="agb-today__row">
                <span className="agb-today__icon" aria-hidden="true"><AgIcon name="bank" size={20} managedId={false} /></span>
                <span className="min-w-0 flex-1">
                  <span className="agb-today__title ag-num">{bankName(acc.bank_code)} {maskAccountNumber(acc.account_number)}</span>
                  <span className="agb-today__hint">
                    a.n. {acc.account_holder_name}{acc.label ? ` · ${acc.label}` : ''}{acc.source === 'history' ? t(' · from past withdrawals', ' · dari riwayat penarikan') : ''}
                  </span>
                  <NameMatchNote holder={acc.account_holder_name} profileName={profileName} compact />
                </span>
                {i === 0 && <AgChip className="shrink-0">{t('Main', 'Utama')}</AgChip>}
                <button type="button" onClick={() => onDelete(i)} aria-label={`${t('Remove account', 'Hapus rekening')} ${bankName(acc.bank_code)}`} className="ag-press grid h-11 w-9 shrink-0 place-items-center text-ds-ink3">
                  <XCircle size={18} />
                </button>
              </div>
            ))}
          </AgGlass>
        )}
        {form ? (
          <div className="space-y-3">
            <p className="agb-today__hint">{t('Use an account in your own name. Money only goes to the partner’s account.', 'Pakai rekening atas nama Anda. Dana hanya dikirim ke rekening atas nama mitra.')}</p>
            <select className="ag-wd-field font-semibold" aria-label="Bank" value={bank} onChange={e => setBank(e.target.value)}>
              <option value="">{t('Choose a bank', 'Pilih bank')}</option>
              {BANK_OPTIONS.map(b => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
            <input className="ag-wd-field ag-num" aria-label={t('Account number', 'Nomor rekening')} inputMode="numeric" placeholder={t('Account number', 'Nomor rekening')} value={number} onChange={e => setNumber(e.target.value.replace(/\D/g, ''))} />
            <input className="ag-wd-field" aria-label={t('Account holder', 'Nama pemilik rekening')} placeholder={t('Name as in the passbook', 'Nama sesuai buku tabungan')} value={holder} onChange={e => setHolder(e.target.value)} />
            <NameMatchNote holder={holder} profileName={profileName} />
            <AgButton className="w-full" disabled={!ready} onClick={() => { onSave({ bank_code: bank, account_number: number.trim(), account_holder_name: holder.trim() }); clear(); }}>
              <CheckCircle2 size={17} aria-hidden="true" /> {t('Save account', 'Simpan rekening')}
            </AgButton>
          </div>
        ) : (
          <AgButton variant="glass" icon="plus" className="w-full" onClick={() => setAdding(true)}>{t('Add an account', 'Tambah rekening')}</AgButton>
        )}
      </div>
    </AgBottomSheet>
  );
};

/* ── Koin SurePath ──────────────────────────────────────────────────────── */
export const CoinSheet: React.FC<{ open: boolean; onClose: () => void; t: Tr; agentId: string; coins: number; en: boolean; onSell: () => void }> = ({ open, onClose, t, agentId, coins, en, onSell }) => {
  const [rows, setRows] = useState<SpCoinLedger[] | null>(null);
  useEffect(() => {
    if (!open || !agentId) return;
    let alive = true;
    setRows(null);
    getAgentCoinLedger(agentId).then(r => { if (alive) setRows(r); }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [open, agentId]);
  return (
    <AgBottomSheet open={open} onClose={onClose} title={t('SurePath coins', 'Koin SurePath')}>
      <div className="space-y-4">
        <div>
          <p className="agb-ins__total ag-num">{coins.toLocaleString(en ? 'en-GB' : 'id-ID')} {t('coins', 'koin')}</p>
          <p className="agb-today__hint">
            {t('Worth', 'Setara')} {formatIDR(coins * 1000)}. {t('Coins stay in your account and are not part of a withdrawal.', 'Koin tetap tersimpan dan tidak ikut ditarik.')}
          </p>
        </div>
        {rows === null ? <AgListSkeleton rows={3} label={t('Loading coins', 'Memuat koin')} /> : (
          <AgGlass className="overflow-hidden">
            {rows.length === 0 ? (
              <AgEmpty icon="coin" title={t('No coins yet', 'Belum ada koin')} body={t('You earn coins when a policy is issued.', 'Koin masuk saat polis yang Anda jual terbit.')}
                action={{ label: t('Sell a policy', 'Jual polis'), onClick: onSell }} />
            ) : rows.map((e, i) => {
              const earned = e.type === 'EARNED';
              return (
                <div key={e.id ?? i} className="agb-today__row">
                  <span className="agb-today__icon" data-tone={earned ? 'spark' : undefined} aria-hidden="true"><AgIcon name="coin" size={20} managedId={false} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="agb-today__title">{e.description ?? (earned ? t('Coins earned', 'Koin masuk') : t('Coins used', 'Koin dipakai'))}</span>
                    <span className="agb-today__hint">{e.created_at ? new Date(e.created_at).toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</span>
                  </span>
                  <span className="agb-sum" data-in={earned || undefined}>{earned ? '+' : '−'}{Math.abs(e.coins).toLocaleString('id-ID')}</span>
                </div>
              );
            })}
          </AgGlass>
        )}
      </div>
    </AgBottomSheet>
  );
};

/* ── Simulator komisi ───────────────────────────────────────────────────── */
export const SimulatorSheet: React.FC<{ open: boolean; onClose: () => void; t: Tr; rows: SpCommission[]; onSell: () => void }> = ({ open, onClose, t, rows, onSell }) => {
  // Rate rata-rata dari riwayat mitra sendiri; 10% hanya bila riwayatnya belum cukup.
  const rate = effectiveCommissionRate(rows);
  const [count, setCount] = useState(5);
  const [premium, setPremium] = useState(5_000_000);
  const sim = simulateCommission({ countPerMonth: count, avgPremium: premium, ratePct: rate ?? 10 });
  return (
    <AgBottomSheet open={open} onClose={onClose} title={t('Commission simulator', 'Simulator komisi')}>
      <div className="space-y-4">
        <div>
          <p className="agb-today__hint">{t('Per month, about', 'Sebulan sekitar')}</p>
          <p className="agb-ins__total ag-num">{formatIDR(sim.monthlyCommission)}</p>
          <p className="agb-today__hint ag-num">{formatIDR(sim.yearlyCommission)} {t('a year', 'setahun')}</p>
        </div>
        <div className="agb-stepper">
          <span className="min-w-0 flex-1">
            <span className="agb-today__title">{t('Policies a month', 'Polis per bulan')}</span>
          </span>
          <button type="button" className="ag-iconbtn ag-press" aria-label={t('One less', 'Kurangi satu')} disabled={count <= 1} onClick={() => setCount(c => Math.max(1, c - 1))}><span aria-hidden="true">−</span></button>
          <output className="agb-stepper__value ag-num" aria-live="polite">{count}</output>
          <button type="button" className="ag-iconbtn ag-press" aria-label={t('One more', 'Tambah satu')} disabled={count >= 200} onClick={() => setCount(c => Math.min(200, c + 1))}><span aria-hidden="true">+</span></button>
        </div>
        <label className="block">
          <span className="ag-wd-label">{t('Average premium', 'Rata-rata premi')}</span>
          <input className="ag-wd-field ag-num mt-1.5" inputMode="numeric" value={premium ? `Rp ${premium.toLocaleString('id-ID')}` : ''} placeholder="Rp 0"
            onChange={e => setPremium(Math.min(1_000_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))} />
        </label>
        <p className="agb-today__hint">
          {rate !== null
            ? t(`Uses ${rate.toFixed(1)}%, the average from your own history.`, `Memakai ${rate.toFixed(1).replace('.', ',')}%, rata-rata dari riwayat Anda sendiri.`)
            : t('Uses the standard 10% until you have a history.', 'Memakai 10% sampai Anda punya riwayat komisi.')}
        </p>
        <AgButton className="w-full" onClick={onSell}>{t('Sell a policy', 'Jual polis')}</AgButton>
      </div>
    </AgBottomSheet>
  );
};
