// Tiga daftar di layar Dompet: Riwayat, Komisi, Penarikan (v2.77.0).
// Murni tampilan. Aturan dan katanya di lib/dompet.ts.
import React, { useState } from 'react';
import { Download } from 'lucide-react';
import type { SpCommission, WalletTransaction, Withdrawal } from '../../../services/dbTypes';
import { maskAccountNumber, sanitizeCsvCell } from '../../../services/agentSecurity';
import { bankName } from '../../../services/agentBankAccounts';
import {
  WITHDRAWAL_STEPS, commissionByProduct, groupByDay, ledgerNote, ledgerTitle, withdrawalReturned, withdrawalStage, withdrawalStatus,
} from '../../../lib/dompet';
import { AgButton, AgChip, AgEmpty, AgGlass, AgIcon, AgLoadError, AgSegmentedTabs, type AgTabOption } from '../ui/kit';
import type { AgIconName } from '../ui/AgIcon';

export type Tr = (en: string, id: string) => string;

const IDR = (n: number) => 'Rp ' + Math.abs(n).toLocaleString('id-ID');
const PAGE = 15;

const PRODUCT_ICON: Record<string, AgIconName> = {
  CAR: 'car', MOTORCYCLE: 'motor', TRAVEL: 'travel', PA: 'health', MPAR: 'gadget', LIFE: 'health',
};
export const productName = (t: Tr, type: string) => ({
  CAR: t('Car', 'Mobil'), MOTORCYCLE: t('Motorcycle', 'Motor'), TRAVEL: t('Travel', 'Perjalanan'),
  PA: t('Personal accident', 'Kecelakaan diri'), MPAR: 'Gadget', LIFE: t('Life', 'Jiwa'),
}[type] ?? t('Other', 'Lainnya'));

function saveCsv(name: string, header: string[], rows: unknown[][]) {
  const text = [header.map(h => sanitizeCsvCell(h, true)).join(','), ...rows.map(r => r.map(v => sanitizeCsvCell(v as string)).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const ListBar: React.FC<{ note: string; csv?: { label: string; onClick: () => void } }> = ({ note, csv }) => (
  <div className="agb-listbar">
    <p>{note}</p>
    {csv && (
      <button type="button" onClick={csv.onClick} className="ag-press">
        <Download size={15} aria-hidden="true" /> {csv.label}
      </button>
    )}
  </div>
);

const More: React.FC<{ left: number; t: Tr; onClick: () => void }> = ({ left, t, onClick }) => (
  left > 0 ? <AgButton variant="glass" onClick={onClick} className="w-full">{t(`Show ${left} more`, `Tampilkan ${left} lagi`)}</AgButton> : null
);

const timeOf = (iso: string | undefined | null, en: boolean) => {
  const d = new Date(iso ?? NaN);
  return Number.isFinite(d.getTime()) ? d.toLocaleTimeString(en ? 'en-GB' : 'id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
};
const dateOf = (iso: string | undefined | null, en: boolean) => {
  const d = new Date(iso ?? NaN);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};

/* ── Riwayat: uang masuk dan keluar, per hari ───────────────────────────── */
export const LedgerPanel: React.FC<{ txns: WalletTransaction[]; hidden: boolean; en: boolean; t: Tr; onSell: () => void }> = ({ txns, hidden, en, t, onSell }) => {
  const [limit, setLimit] = useState(PAGE);
  if (txns.length === 0) {
    return (
      <AgGlass className="overflow-hidden">
        <AgEmpty scene="komisi" title={t('No money in yet', 'Belum ada dana masuk')}
          body={t('Commission lands here once your client pays.', 'Komisi masuk ke sini setelah klien Anda membayar.')}
          action={{ label: t('Sell a policy', 'Jual polis'), onClick: onSell }} />
      </AgGlass>
    );
  }
  const csv = () => saveCsv('SurePath-Mutasi-Dompet', ['Tanggal', 'Jenis', 'Keterangan', 'Nominal (IDR)', 'Saldo Akhir (IDR)'],
    txns.map(tx => [new Date(tx.created_at).toISOString().slice(0, 19).replace('T', ' '), tx.type ?? '', tx.description ?? '', tx.amount, tx.balance_after]));
  return (
    <section aria-label={t('Wallet history', 'Riwayat mutasi')} className="space-y-4">
      <ListBar note={t(`Last ${txns.length} entries`, `${txns.length} mutasi terakhir`)} csv={{ label: t('Export CSV', 'Unduh CSV'), onClick: csv }} />
      {groupByDay<WalletTransaction>(txns.slice(0, limit), en).map(day => (
        <div key={day.key}>
          <h3 className="agb-day">{day.label}</h3>
          <AgGlass className="overflow-hidden">
            {day.items.map(tx => {
              const incoming = tx.amount > 0;
              const note = [timeOf(tx.created_at, en), ledgerNote(tx)].filter(Boolean).join(' · ');
              return (
                <div key={tx.id} className="agb-today__row">
                  <span className="agb-today__icon" data-tone={incoming ? 'leaf' : undefined} aria-hidden="true">
                    <AgIcon name={incoming ? 'download' : 'withdraw'} size={19} managedId={false} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="agb-today__title">{ledgerTitle(tx, en)}</span>
                    <span className="agb-today__hint truncate">{note}</span>
                  </span>
                  <span className="agb-sum" data-in={incoming || undefined}>{hidden ? 'Rp ••••' : `${incoming ? '+' : '−'}${IDR(tx.amount)}`}</span>
                </div>
              );
            })}
          </AgGlass>
        </div>
      ))}
      <More left={txns.length - limit} t={t} onClick={() => setLimit(txns.length)} />
    </section>
  );
};

/* ── Komisi: per klien, dengan yang masih menunggu paling mudah dicari ──── */
export type CommissionFilter = 'all' | 'pending' | 'paid' | 'product';

export const CommissionPanel: React.FC<{
  rows: SpCommission[] | null;
  filter: CommissionFilter;
  onFilter: (f: CommissionFilter) => void;
  hidden: boolean;
  en: boolean;
  t: Tr;
  onSell: () => void;
  onRetry: () => void;
  busy?: boolean;
}> = ({ rows, filter, onFilter, hidden, en, t, onSell, onRetry, busy }) => {
  const [limit, setLimit] = useState(PAGE);
  if (rows === null) return <AgLoadError title={t('Commissions could not be loaded', 'Daftar komisi belum bisa dimuat')} body={en ? 'Check your connection, then try again.' : undefined} retryLabel={t('Try again', 'Coba lagi')} onRetry={onRetry} busy={busy} />;
  if (rows.length === 0) {
    return (
      <AgGlass className="overflow-hidden">
        <AgEmpty scene="komisi" title={t('No commission yet', 'Belum ada komisi')}
          body={t('Every policy you sell shows its commission here.', 'Setiap polis yang Anda jual memunculkan komisinya di sini.')}
          action={{ label: t('Sell a policy', 'Jual polis'), onClick: onSell }} />
      </AgGlass>
    );
  }
  const pending = rows.filter(c => c.status === 'PENDING');
  const paid = rows.filter(c => c.status === 'PAID');
  const options: Array<AgTabOption<CommissionFilter>> = [
    { id: 'all', label: t('All', 'Semua'), count: rows.length },
    { id: 'pending', label: t('Waiting', 'Menunggu'), count: pending.length },
    { id: 'paid', label: t('Paid', 'Dibayar'), count: paid.length },
    { id: 'product', label: t('By product', 'Per produk') },
  ];
  const list = filter === 'pending' ? pending : filter === 'paid' ? paid : rows;
  const note = filter === 'pending' ? t('Lands in your balance once the client pays', 'Masuk ke saldo setelah klien membayar')
    : filter === 'paid' ? t('Already in your balance', 'Sudah masuk ke saldo Anda')
      : filter === 'product' ? t('Commission per product', 'Komisi per produk')
        : t(`${rows.length} commissions`, `${rows.length} komisi`);
  const csv = () => saveCsv('SurePath-Komisi', ['Tanggal', 'Klien', 'Produk', 'Premi (IDR)', 'Komisi (IDR)', 'Status'],
    rows.map(c => [c.created_at ? new Date(c.created_at).toISOString().slice(0, 10) : '', c.client_name ?? '', c.product_type ?? '', c.premium_amount ?? 0, c.commission_amount ?? 0, c.status ?? '']));
  return (
    <section aria-label={t('Commissions', 'Daftar komisi')} className="space-y-3">
      <AgSegmentedTabs options={options} value={filter} onChange={(f) => { onFilter(f); setLimit(PAGE); }} layoutId="ag-commission-filter" />
      <ListBar note={note} csv={{ label: t('Export CSV', 'Unduh CSV'), onClick: csv }} />
      <AgGlass className="overflow-hidden">
        {filter === 'product' ? commissionByProduct(rows).map(p => (
          <div key={p.type} className="agb-today__row">
            <span className="agb-today__icon" data-tone="leaf" aria-hidden="true"><AgIcon name={PRODUCT_ICON[p.type] ?? 'policy'} size={20} managedId={false} /></span>
            <span className="min-w-0 flex-1">
              <span className="agb-today__title">{productName(t, p.type)}</span>
              <span className="agb-today__hint">{t(`${p.count} commissions`, `${p.count} komisi`)}</span>
            </span>
            <span className="text-right">
              <span className="agb-sum">{hidden ? 'Rp ••••' : IDR(p.paid)}</span>
              {p.pending > 0 && <span className="agb-today__hint ag-num">{hidden ? '••••' : IDR(p.pending)} {t('waiting', 'menunggu')}</span>}
            </span>
          </div>
        )) : list.length === 0 ? (
          <AgEmpty icon="commission" title={filter === 'pending' ? t('Nothing is waiting', 'Tidak ada yang menunggu') : t('None paid yet', 'Belum ada yang dibayar')}
            action={{ label: t('See all', 'Lihat semua'), onClick: () => onFilter('all') }} />
        ) : list.slice(0, limit).map((c, i) => (
          <div key={c.id ?? i} className="agb-today__row">
            <span className="agb-today__icon" data-tone={c.status === 'PAID' ? 'leaf' : c.status === 'PENDING' ? 'spark' : undefined} aria-hidden="true">
              <AgIcon name={PRODUCT_ICON[c.product_type] ?? 'policy'} size={20} managedId={false} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="agb-today__title">{c.client_name || t('Client', 'Klien')}</span>
              <span className="agb-today__hint">{productName(t, c.product_type)} · {dateOf(c.created_at, en)}</span>
            </span>
            <span className="text-right">
              <span className="agb-sum" data-in={c.status === 'PAID' || undefined} data-off={c.status === 'CANCELLED' || undefined}>{hidden ? 'Rp ••••' : IDR(c.commission_amount)}</span>
              <span className="agb-today__hint">{c.status === 'PAID' ? t('Paid', 'Dibayar') : c.status === 'PENDING' ? t('Waiting', 'Menunggu') : t('Cancelled', 'Batal')}</span>
            </span>
          </div>
        ))}
      </AgGlass>
      {filter !== 'product' && <More left={list.length - limit} t={t} onClick={() => setLimit(list.length)} />}
    </section>
  );
};

/* ── Penarikan: sampai mana, dan apakah dananya kembali bila gagal ──────── */
export const WithdrawalPanel: React.FC<{
  rows: Withdrawal[]; txns: WalletTransaction[]; hidden: boolean; en: boolean; t: Tr;
  canWithdraw: boolean; onWithdraw: () => void; onSell: () => void;
  /** Penarikan yang selesai: catatan dompet dikurangi yang masih berjalan. Masih termasuk biaya transfer. */
  withdrawn: number;
}> = ({ rows, txns, withdrawn, hidden, en, t, canWithdraw, onWithdraw, onSell }) => {
  const [limit, setLimit] = useState(8);
  if (rows.length === 0) {
    return (
      <AgGlass className="overflow-hidden">
        <AgEmpty scene="komisi" title={t('No withdrawals yet', 'Belum ada penarikan')}
          body={canWithdraw
            ? t('Your balance can go to your bank account now.', 'Saldo Anda sudah bisa dikirim ke rekening.')
            : t('You can withdraw from Rp 10,000.', 'Dana bisa ditarik mulai dari Rp 10.000.')}
          action={canWithdraw ? { label: t('Withdraw funds', 'Tarik dana'), onClick: onWithdraw } : { label: t('Sell a policy', 'Jual polis'), onClick: onSell }} />
      </AgGlass>
    );
  }
  return (
    <section aria-label={t('Withdrawals', 'Riwayat penarikan')} className="space-y-3">
      {withdrawn > 0 && <ListBar note={t(`Withdrawn so far ${hidden ? 'Rp ••••' : IDR(withdrawn)}, fees included`, `Selesai ditarik ${hidden ? 'Rp ••••' : IDR(withdrawn)}, termasuk biaya`)} />}
      {rows.slice(0, limit).map(wd => {
        const { label, tone } = withdrawalStatus(wd.status);
        const stage = withdrawalStage(String(wd.status ?? ''));
        const back = stage < 0 && withdrawalReturned(wd.id, txns);
        return (
          <AgGlass key={wd.id} className="p-4">
            <div className="agb-wd__head">
              <div className="min-w-0">
                <p className="agb-wd__sum">{hidden ? 'Rp ••••' : IDR(wd.net_amount)}</p>
                <p className="agb-today__hint">{t('to', 'ke')} {bankName(wd.bank_code)} {maskAccountNumber(wd.account_number)}</p>
              </div>
              <AgChip tone={tone}>{label}</AgChip>
            </div>
            {stage >= 0 && stage < WITHDRAWAL_STEPS.length && (
              <ol className="ag-steps__rail mt-4" aria-label={label} style={{ ['--n' as string]: WITHDRAWAL_STEPS.length, ['--done' as string]: stage / (WITHDRAWAL_STEPS.length - 1) }}>
                {WITHDRAWAL_STEPS.map((name, i) => (
                  <li key={name} className="ag-steps__item" data-state={i < stage ? 'done' : i === stage ? 'active' : 'todo'} aria-current={i === stage ? 'step' : undefined}>
                    <span className="ag-steps__hit">
                      <span className="ag-steps__dot" aria-hidden="true">{i < stage && <AgIcon name="check" size={11} strokeWidth={3.4} />}</span>
                      <span className="ag-steps__label">{name}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {stage < 0 && (
              <p className="agb-wd__note" data-tone={wd.status === 'CANCELLED' ? undefined : 'danger'}>
                {[wd.rejection_reason && `${t('Reason', 'Alasan ditolak')}: ${String(wd.rejection_reason).trim().replace(/\.$/, '')}.`, back && t('The money is back in your balance.', 'Dananya sudah kembali ke saldo Anda.')].filter(Boolean).join(' ')
                  || t('Ask the operator for details.', 'Tanyakan detailnya ke operator.')}
              </p>
            )}
            <p className="agb-wd__meta">
              {dateOf(wd.created_at, en)} · {t('Requested', 'Diminta')} {hidden ? '••••' : IDR(wd.amount)}, {t('fee', 'biaya')} {IDR(wd.xendit_fee)}
              {wd.scheduled_disburse_at && stage >= 0 && stage < 4 && (
                <> · {t('Scheduled for', 'Dijadwalkan cair')} {dateOf(wd.scheduled_disburse_at, en)}, {timeOf(wd.scheduled_disburse_at, en)}</>
              )}
            </p>
          </AgGlass>
        );
      })}
      <More left={rows.length - limit} t={t} onClick={() => setLimit(rows.length)} />
    </section>
  );
};
