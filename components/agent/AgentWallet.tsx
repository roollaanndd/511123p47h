import React, { useState, useEffect, useMemo } from 'react';
import { ArrowUpRight, CheckCircle2, XCircle, AlertCircle, Info, Eye, EyeOff, Download } from 'lucide-react';
import {
  getMyWallet, getMyWalletTransactions, getMyWithdrawals,
  requestWithdrawal, getAgentCoinBalance,
  supabase,
  type AgentWallet, type WalletTransaction, type Withdrawal
} from '../../services/supabaseService';
import {
  maskAccountNumber, sanitizeCsvCell, validateWithdrawalInput,
} from '../../services/agentSecurity';
import ModuleIcon from '../shared/ModuleIcon';
import { HoldToFill, Spinner, useShake } from '../ui';
import { AgGlass, AgSection, AgEmpty, AgChip, AgPageHeader, AgButton, AgBottomSheet, AgSegmentedTabs, AgAmount, type AgTabOption } from './ui/kit';
import AgIcon from './ui/AgIcon';
import { AgArt } from './ui/art';
import AgentKycSheet from './AgentKycSheet';
import { getAgentKycStatus, type AgentKycStatus } from '../../services/agentKyc';

const BANKS = [
  { code: 'BCA',     name: 'BCA' },
  { code: 'MANDIRI', name: 'Mandiri' },
  { code: 'BNI',     name: 'BNI' },
  { code: 'BRI',     name: 'BRI' },
  { code: 'CIMB',    name: 'CIMB Niaga' },
  { code: 'PERMATA', name: 'Permata' },
  { code: 'DANAMON', name: 'Danamon' },
  { code: 'BSI',     name: 'BSI' },
];

const IDR = (n: number) => 'Rp ' + Math.abs(n).toLocaleString('id-ID');

const statusBadge = (status: string) => {
  const map: Record<string, string> = {
    PENDING_L1:  'bg-amber-500/10 text-ds-amber border-amber-500/20',
    PENDING_L2:  'bg-orange-500/10 text-orange-500 border-orange-500/20',
    PENDING_L3:  'bg-red-500/10 text-red-400 border-red-500/20',
    APPROVED:    'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    PROCESSING:  'bg-brand-500/10 text-brand-700 dark:text-brand-300 border-brand-500/20',
    DISBURSED:   'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 border-brand-500/20',
    FAILED:      'bg-red-500/10 text-red-500 border-red-500/20',
    REJECTED:    'bg-red-500/10 text-red-500 border-red-500/20',
    CANCELLED:   'bg-neutral-500/10 text-neutral-500 dark:text-neutral-400 border-neutral-500/20',
  };
  const label: Record<string, string> = {
    PENDING_L1: 'Menunggu Persetujuan L1', PENDING_L2: 'Menunggu L2', PENDING_L3: 'Menunggu L3',
    APPROVED: 'Disetujui', PROCESSING: 'Diproses', DISBURSED: 'Cair',
    FAILED: 'Gagal', REJECTED: 'Ditolak', CANCELLED: 'Dibatalkan',
  };
  return { cls: map[status] ?? 'bg-neutral-500/10 text-neutral-500', label: label[status] ?? status };
};

interface SavedAccount {
  bank_code: string;
  account_number: string;
  account_holder_name: string;
  label?: string;
}

// ─── T&C Bottom Sheet (animated + accessible checkbox + Esc dismiss) ────────
const WithdrawalTnCModal: React.FC<{
  open: boolean;
  amount: number;
  fee: number;
  onAccept: () => void;
  onCancel: () => void;
}> = ({ open, amount, fee, onAccept, onCancel }) => {
  const [agreed, setAgreed] = useState(false);
  useEffect(() => { if (!open) setAgreed(false); }, [open]);

  return (
    <AgBottomSheet open={open} onClose={onCancel} title="Syarat Penarikan Dana">
      <div className="space-y-4">
        <div className="space-y-2.5 text-xs text-ds-ink2 leading-relaxed">
          <div className="flex gap-2"><span className="text-brand-700 dark:text-brand-300 font-bold">①</span> Biaya transfer: <span className="text-ds-ink font-bold">{IDR(fee)}</span> per transaksi</div>
          <div className="flex gap-2"><span className="text-brand-700 dark:text-brand-300 font-bold">②</span> Minimum penarikan: <span className="text-ds-ink font-bold">Rp 10.000</span></div>
          <div className="flex gap-2"><span className="text-brand-700 dark:text-brand-300 font-bold">③</span> Proses pencairan: <span className="text-ds-ink font-bold">1–3 hari kerja</span> setelah semua persetujuan</div>
          <div className="flex gap-2"><span className="text-ds-amber font-bold">④</span> Penarikan <span className="text-ds-ink font-bold">&gt; Rp 10 juta</span> memerlukan persetujuan L1 + L2</div>
          <div className="flex gap-2"><span className="text-ds-red font-bold">⑤</span> Penarikan <span className="text-ds-ink font-bold">&gt; Rp 25 juta</span> memerlukan persetujuan L1 + L2 + L3 (24 jam)</div>
          <div className="flex gap-2"><span className="text-brand-700 dark:text-brand-300 font-bold">⑥</span> Dana hanya ditransfer ke rekening yang telah terdaftar atas nama agen</div>
          <div className="flex gap-2"><span className="text-brand-700 dark:text-brand-300 font-bold">⑦</span> SurePath tidak bertanggung jawab atas kesalahan data rekening yang diinput agen</div>
        </div>
        <div className="bg-ds-card2 rounded-2xl px-4 py-3 flex justify-between items-center">
          <span className="text-xs font-bold text-ds-ink2">Jumlah yang diterima</span>
          <span className="text-sm font-bold text-ds-ink ag-num">{IDR(Math.max(0, amount - fee))}</span>
        </div>
        <label className="flex items-start gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={agreed}
            onChange={e => setAgreed(e.target.checked)}
            className="mt-0.5 h-5 w-5 rounded-md accent-brand-500 shrink-0"
          />
          <span className="text-xs text-ds-ink2 leading-relaxed">
            Saya membaca dan menyetujui seluruh syarat dan ketentuan penarikan dana SurePath.
          </span>
        </label>
        <div className="flex gap-3 pt-1">
          <AgButton variant="glass" onClick={onCancel} className="flex-1">Batal</AgButton>
          <AgButton variant="primary" onClick={onAccept} disabled={!agreed} className="flex-1">Lanjut</AgButton>
        </div>
      </div>
    </AgBottomSheet>
  );
};

interface WithdrawFormProps {
  balance: number;
  coinBalance: number;
  onSuccess: () => void;
  onCancel: () => void;
  savedAccounts: SavedAccount[];
  onSaveAccount: (account: SavedAccount) => void;
  onDeleteAccount: (idx: number) => void;
  profileName?: string;
}

const WithdrawForm: React.FC<WithdrawFormProps> = ({
  balance, coinBalance, onSuccess, onCancel,
  savedAccounts, onSaveAccount, onDeleteAccount, profileName,
}) => {
  const [amount, setAmount] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accNum, setAccNum] = useState('');
  const [accName, setAccName] = useState('');
  const [accLabel, setAccLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [showTnC, setShowTnC] = useState(false);
  const [addingNew, setAddingNew] = useState(savedAccounts.length === 0);
  // v2.44.0: foto verifikasi wajib sebelum pencairan pertama. `null` berarti
  // status belum diketahui; server tetap memeriksa, jadi formulir tidak
  // menunggu status ini untuk bisa dipakai.
  const [kycComplete, setKycComplete] = useState<boolean | null>(null);
  const [showKyc, setShowKyc] = useState(false);
  useEffect(() => {
    let alive = true;
    getAgentKycStatus().then(s => { if (alive && s) setKycComplete(s.complete); });
    return () => { alive = false; };
  }, []);

  const amt = parseInt(amount.replace(/\D/g, '')) || 0;
  const fee = 5000;
  const net = amt - fee;
  const needsL2 = amt >= 10_000_000;
  const needsL3 = amt >= 25_000_000;

  const fillAccount = (acc: SavedAccount) => {
    setBankCode(acc.bank_code);
    setAccNum(acc.account_number);
    setAccName(acc.account_holder_name);
    setAddingNew(false);
  };

  const applyPreset = (ratio: number) => {
    const val = Math.floor((balance * ratio) / 1000) * 1000;
    if (val >= 10_000) setAmount(String(val));
    else if (balance >= 10_000) setAmount(String(Math.floor(balance)));
  };

  const errShake = useShake<HTMLParagraphElement>();
  useEffect(() => { if (err) errShake.shake(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [err]);

  const doSubmit = async () => {
    setErr('');
    setLoading(true);
    try {
      const res = await requestWithdrawal({
        amount: amt,
        bank_code: bankCode,
        account_number: accNum.trim(),
        account_holder_name: accName.trim(),
      });
      if (res.success) {
        const existing = savedAccounts.find(a => a.account_number === accNum.trim() && a.bank_code === bankCode);
        if (!existing) {
          onSaveAccount({ bank_code: bankCode, account_number: accNum.trim(), account_holder_name: accName.trim(), label: accLabel.trim() || undefined });
        }
        onSuccess();
      } else if (res.code === 'KYC_PHOTOS_REQUIRED') {
        setKycComplete(false);
        setShowKyc(true);
      } else {
        setErr(res.error ?? 'Terjadi kesalahan');
      }
    } catch (err) {
      console.error('Error submitting withdrawal:', err);
      setErr('Permintaan penarikan tidak berhasil. Periksa koneksi dan coba kembali.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitClick = () => {
    setErr('');
    const check = validateWithdrawalInput({
      amount: amt,
      balance,
      bankCode,
      accountNumber: accNum,
      accountHolderName: accName,
    });
    if ('error' in check) {
      setErr(check.error);
      return;
    }
    if (kycComplete === false) {
      setShowKyc(true);
      return;
    }
    setShowTnC(true);
  };

  return (
    <>
      <WithdrawalTnCModal
        open={showTnC}
        amount={amt}
        fee={fee}
        onAccept={() => { setShowTnC(false); void doSubmit(); }}
        onCancel={() => setShowTnC(false)}
      />
      <AgentKycSheet
        open={showKyc}
        reason="withdrawal"
        onClose={() => setShowKyc(false)}
        onComplete={() => { setShowKyc(false); setKycComplete(true); setShowTnC(true); }}
      />
      <div className="space-y-4 px-4">
        {/* Registered bank accounts */}
        {savedAccounts.length > 0 && (
          <div className="space-y-2">
            <p className="text-2xs font-bold text-ds-ink3">Rekening Terdaftar</p>
            {savedAccounts.map((acc, idx) => (
              <div key={idx} className={`p-4 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${bankCode === acc.bank_code && accNum === acc.account_number ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15' : 'border-ds-border bg-ds-card'}`}>
                <button type="button" className="flex-1 text-left" onClick={() => fillAccount(acc)}>
                  <p className="text-xs font-bold text-ds-ink ag-num">{acc.bank_code} · {maskAccountNumber(acc.account_number)}</p>
                  <p className="text-2xs text-ds-ink3">{acc.account_holder_name}{acc.label ? ` · ${acc.label}` : ''}</p>
                </button>
                <button type="button" onClick={() => onDeleteAccount(idx)} aria-label="Hapus rekening" className="ag-press p-1.5 rounded-xl bg-ds-card2 text-ds-ink3 hover:text-ds-red transition-colors">
                  <XCircle size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => { setBankCode(''); setAccNum(''); setAccName(''); setAccLabel(''); setAddingNew(true); }}
              className="ag-press w-full py-3 rounded-2xl border border-dashed border-ds-border text-2xs font-bold text-ds-ink3 hover:border-ds-ink2 transition-colors"
            >
              + Tambah Rekening Baru
            </button>
          </div>
        )}

        {/* New account form */}
        {addingNew && (
          <div className="space-y-3 p-4 rounded-2xl border border-ds-border bg-ds-card2">
            <p className="text-2xs font-bold text-ds-ink3">Rekening Baru</p>
            <select className="w-full bg-ds-card border border-ds-border rounded-xl h-12 px-4 text-base font-semibold text-ds-ink outline-none focus:border-brand-500" value={bankCode} onChange={e => setBankCode(e.target.value)}>
              <option value="">Pilih Bank</option>
              {BANKS.map(b => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
            <input className="w-full h-12 px-4 rounded-xl border border-ds-border bg-ds-card text-ds-ink text-base focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 outline-none transition ag-num" inputMode="numeric" placeholder="Nomor Rekening" value={accNum} onChange={e => setAccNum(e.target.value.replace(/\D/g, ''))} />
            <input className="w-full h-12 px-4 rounded-xl border border-ds-border bg-ds-card text-ds-ink text-base focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 outline-none transition" placeholder="Nama Pemegang (sesuai buku tabungan)" value={accName} onChange={e => setAccName(e.target.value)} />
            <input className="w-full h-12 px-4 rounded-xl border border-ds-border bg-ds-card text-ds-ink text-base focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 outline-none transition" placeholder='Label (opsional, cth: "Rekening Utama")' value={accLabel} onChange={e => setAccLabel(e.target.value)} />
            {accName && profileName && accName.toUpperCase() !== profileName.toUpperCase() && (
              <p className="text-2xs text-ds-amber flex items-center gap-1"><AlertCircle size={11} />Nama tidak cocok dengan nama terdaftar: {profileName}</p>
            )}
            {bankCode && accNum.trim() && accName.trim() && (
              <AgButton
                variant="primary"
                onClick={() => {
                  onSaveAccount({ bank_code: bankCode, account_number: accNum.trim(), account_holder_name: accName.trim(), label: accLabel.trim() || undefined });
                  setBankCode(''); setAccNum(''); setAccName(''); setAccLabel(''); setAddingNew(false);
                }}
                className="w-full mt-2"
              >
                <CheckCircle2 size={14} />
                Simpan Rekening
              </AgButton>
            )}
          </div>
        )}

        <div className="space-y-2">
          <label className="text-2xs font-bold text-ds-ink3">Jumlah Penarikan</label>
          <input
            className="w-full h-12 px-4 rounded-xl border border-ds-border bg-ds-card text-ds-ink text-base focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 outline-none transition ag-num"
            inputMode="numeric"
            placeholder="0"
            value={amount ? parseInt(amount.replace(/\D/g, '') || '0').toLocaleString('id-ID') : ''}
            onChange={e => setAmount(e.target.value.replace(/\D/g, ''))}
          />
          {balance >= 10_000 && (
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: '25%', ratio: 0.25 },
                { label: '50%', ratio: 0.5 },
                { label: 'Semua', ratio: 1 },
              ].map(p => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p.ratio)}
                  className="ag-press py-2 rounded-xl text-xs font-bold text-brand-700 bg-brand-50 dark:text-brand-300 dark:bg-brand-500/15 hover:brightness-95 transition"
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <p className="text-2xs text-ds-ink3 ml-1 ag-num">Saldo: {IDR(balance)} · Biaya: {IDR(fee)} · Diterima: {amt > fee ? IDR(net) : IDR(0)}</p>
        </div>

        {coinBalance > 0 && (
          <div role="note" className="rounded-2xl border border-ds-amber/30 bg-ds-amber/10 p-4 space-y-1.5">
            <p className="text-xs font-bold text-ds-ink">Saldo koin: {coinBalance.toLocaleString('id-ID')} poin</p>
            <p className="text-2xs leading-relaxed text-ds-ink3">
              Penukaran koin ke rekening sedang dinonaktifkan sementara untuk memastikan pencatatan saldo dan penarikan tetap akurat. Poin kamu tetap tersimpan dan tidak digunakan dalam penarikan ini.
            </p>
          </div>
        )}

        {needsL3 && (
          <div className="flex items-start gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl">
            <AlertCircle size={16} className="text-ds-red mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs font-bold text-ds-red">3 Level Persetujuan Diperlukan</p>
              <p className="text-2xs text-red-500/80 dark:text-red-300/80 mt-0.5">Penarikan di atas Rp 25 juta memerlukan L1 + L2 + L3. Pencairan 24 jam setelah semua persetujuan.</p>
            </div>
          </div>
        )}
        {needsL2 && !needsL3 && (
          <div className="flex items-start gap-3 p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl">
            <Info size={16} className="text-ds-amber mt-0.5 flex-shrink-0" />
            <p className="text-xs text-ds-amber">Penarikan di atas Rp 10 juta memerlukan persetujuan L1 + L2.</p>
          </div>
        )}

        {err && <p role="alert" ref={errShake.ref} className="text-xs text-ds-red font-bold px-1">{err}</p>}

        <div className="flex gap-3 pt-2">
          <AgButton variant="glass" onClick={onCancel} className="flex-1">Batal</AgButton>
          <div className="flex-[2]">
            {loading ? (
              <div role="status" className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#187038]/10 px-5 py-3.5 text-sm font-extrabold text-[#187038]">
                <Spinner size={18} label="Memproses" /> Memproses…
              </div>
            ) : (
              <HoldToFill
                key={err || 'ok'}
                label="Tahan untuk tarik dana"
                doneLabel="Diproses"
                disabled={amt < 10000 || !bankCode || !accNum || !accName}
                onComplete={handleSubmitClick}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
};

const SAVED_BANKS_KEY = 'SUREPATH_SAVED_BANKS';
// FIX v1.42.0: bank account PII moved from localStorage to sessionStorage.
// sessionStorage is cleared when the tab closes, limiting XSS exfiltration window.
// Previously bank account numbers + holder names persisted indefinitely in localStorage.
const BANK_STORAGE: Storage | null = typeof sessionStorage !== 'undefined' ? sessionStorage : null;

type WalletTab = 'ledger' | 'withdrawals' | 'accounts';

const AgentWalletView: React.FC = () => {
  const [wallet, setWallet] = useState<AgentWallet | null>(null);
  const [txns, setTxns] = useState<WalletTransaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [tab, setTab] = useState<WalletTab>('ledger');
  const [showWithdrawForm, setShowWithdrawForm] = useState(false);
  const [hideSensitive, setHideSensitive] = useState(false);
  // Bank account management (accounts tab)
  const [newBankCode, setNewBankCode] = useState('');
  const [newAccNum, setNewAccNum] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [coinBalance, setCoinBalance] = useState(0);
  const [kyc, setKyc] = useState<AgentKycStatus | null>(null);
  const [showKycSheet, setShowKycSheet] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => {
    try {
      const raw = BANK_STORAGE?.getItem(SAVED_BANKS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      // migrate old single-account format
      if (Array.isArray(parsed)) return parsed;
      if (parsed?.bank_code) return [parsed];
      return [];
    } catch {
      return [];
    }
  });

  const profileName: string | undefined = (() => {
    try {
      return JSON.parse(sessionStorage.getItem('SUREPATH_SESSION') || '{}')?.name;
    } catch {
      return undefined;
    }
  })();

  const handleSaveAccount = (account: SavedAccount) => {
    const updated = [...savedAccounts, account];
    BANK_STORAGE?.setItem(SAVED_BANKS_KEY, JSON.stringify(updated));
    setSavedAccounts(updated);
  };

  const handleDeleteAccount = (idx: number) => {
    const updated = savedAccounts.filter((_, i) => i !== idx);
    BANK_STORAGE?.setItem(SAVED_BANKS_KEY, JSON.stringify(updated));
    setSavedAccounts(updated);
  };

  const load = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const authUser = await supabase.auth.getUser();
      const uid = authUser.data.user?.id ?? '';
      if (!uid) throw new Error('Sesi pengguna tidak tersedia. Silakan masuk kembali.');
      const [w, t, wd, cb] = await Promise.all([
        getMyWallet(true),
        getMyWalletTransactions(50, true),
        getMyWithdrawals(20, true),
        getAgentCoinBalance(uid, true),
      ]);
      setWallet(w);
      setTxns(t);
      setWithdrawals(wd);
      setCoinBalance(cb);
      // Status foto tidak boleh menggagalkan Dompet: cukup tidak menampilkan pengingat.
      getAgentKycStatus().then(setKyc).catch(() => {});
    } catch (err) {
      console.error('Error loading agent wallet:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const tabOptions: Array<AgTabOption<WalletTab>> = useMemo(() => [
    { id: 'ledger',      label: 'Riwayat',   count: txns.length },
    { id: 'withdrawals', label: 'Penarikan', count: withdrawals.length },
    { id: 'accounts',    label: 'Rekening',  count: savedAccounts.length },
  ], [txns.length, withdrawals.length, savedAccounts.length]);

  const exportLedgerCsv = () => {
    const header = ['Tanggal', 'Jenis', 'Keterangan', 'Nominal (IDR)', 'Saldo Akhir (IDR)'].map(h => sanitizeCsvCell(h, true)).join(',');
    const rows = txns.map(tx => [
      new Date(tx.created_at).toISOString().slice(0, 19).replace('T', ' '),
      tx.type ?? '',
      tx.description ?? '',
      tx.amount,
      tx.balance_after,
    ].map(v => sanitizeCsvCell(v)).join(','));
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SurePath-Mutasi-Dompet-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div role="status" aria-live="polite" aria-label="Memuat data dompet…" className="space-y-5 px-4 pt-4 pb-24 ag-rise">
        <div className="ag-hero p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
              <div className="ag-skel h-3.5 w-28 rounded-full" />
              <div className="ag-skel h-9 w-48 rounded-xl" />
              <div className="ag-skel h-3 w-40 rounded-full" />
            </div>
            <div className="ag-skel h-16 w-16 rounded-2xl shrink-0" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="ag-skel h-16 rounded-2xl" />
            ))}
          </div>
          <div className="ag-skel h-12 w-full rounded-full" />
        </div>
        <div className="ag-skel h-11 w-full rounded-2xl" />
        <div className="space-y-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="ag-skel h-16 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className="mx-4 my-8 ag-rise">
        <AgGlass className="p-5 space-y-3">
          <h2 className="text-sm font-bold" style={{ color: 'var(--ag-ink)' }}>Data dompet belum dapat dimuat</h2>
          <p className="ag-caption leading-relaxed">Saldo dan riwayat belum bisa diverifikasi. Demi keamanan, penarikan dana dinonaktifkan sampai data berhasil dimuat.</p>
          <AgButton variant="primary" size="sm" onClick={() => void load()}>Coba lagi</AgButton>
        </AgGlass>
      </div>
    );
  }

  if (showWithdrawForm) {
    return (
      <div className="space-y-5 pb-24">
        <AgPageHeader
          title="Tarik Dana"
          onBack={() => setShowWithdrawForm(false)}
        />
        <WithdrawForm
          balance={wallet?.balance ?? 0}
          coinBalance={coinBalance}
          onSuccess={() => { setShowWithdrawForm(false); load(); }}
          onCancel={() => setShowWithdrawForm(false)}
          savedAccounts={savedAccounts}
          onSaveAccount={handleSaveAccount}
          onDeleteAccount={handleDeleteAccount}
          profileName={profileName}
        />
      </div>
    );
  }

  const pendingWithdrawTotal = withdrawals
    .filter(w => w.status?.startsWith('PENDING'))
    .reduce((s, w) => s + (w.amount ?? 0), 0);

  return (
    <div className="min-h-screen pb-28">
      {/* Balance card — SurePath Clear Wealth Vault with original illustration */}
      <div className="ag-rise mx-4 mt-4 ag-hero ag-hero--ovo p-5">
        <span className="ag-hero__sheen" aria-hidden="true" />
        <span className="ag-hero__deco" aria-hidden="true" />
        <div className="space-y-4 relative z-10">
          <div className="flex justify-between items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25">
                  Saldo Tersedia
                </span>
                <button
                  type="button"
                  onClick={() => setHideSensitive(v => !v)}
                  aria-label={hideSensitive ? 'Tampilkan angka saldo dan rekening' : 'Sembunyikan angka saldo dan rekening'}
                  aria-pressed={hideSensitive}
                  className="ag-press w-7 h-7 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-800 dark:text-neutral-300 dark:hover:text-white transition-colors"
                >
                  {hideSensitive ? <Eye size={15} /> : <EyeOff size={15} />}
                </button>
              </div>
              <h2 className="ag-display text-neutral-900 dark:text-white tracking-tight">
                {hideSensitive ? 'Rp •••••••' : <AgAmount value={wallet?.balance ?? 0} size="xl" />}
              </h2>
              <p className="ag-caption mt-1 text-left">
                Dompet Komisi Mitra · SurePath Cash
              </p>
            </div>
            <div className="shrink-0 -mr-1 -mt-1">
              <AgArt name="hero-wallet" width={92} className="pointer-events-none select-none drop-shadow-sm" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="ag-hero__glass rounded-[14px] p-3.5 border border-neutral-200/60 dark:border-white/10 text-left">
              <p className="text-xs font-normal text-neutral-500 dark:text-neutral-400">Total Diterima</p>
              <p className="text-neutral-900 dark:text-white mt-1">
                {hideSensitive ? '••••' : <AgAmount value={wallet?.total_earned ?? 0} size="md" showDecimals={false} />}
              </p>
            </div>
            <div className="ag-hero__glass rounded-[14px] p-3.5 border border-neutral-200/60 dark:border-white/10 text-left">
              <p className="text-xs font-normal text-neutral-500 dark:text-neutral-400">Total Ditarik</p>
              <p className="text-neutral-900 dark:text-white mt-1">
                {hideSensitive ? '••••' : <AgAmount value={wallet?.total_withdrawn ?? 0} size="md" showDecimals={false} />}
              </p>
            </div>
            <div className="ag-hero__glass rounded-[14px] p-3.5 border border-neutral-200/60 dark:border-white/10 text-left">
              <p className="text-xs font-normal text-neutral-500 dark:text-neutral-400 mb-0.5">Saldo Koin</p>
              <p className="ag-num text-[16px] font-bold leading-[1.25] text-amber-700 dark:text-amber-300">
                {coinBalance.toLocaleString('id-ID')} Poin
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-normal">≈ {IDR(coinBalance * 1000)}</p>
            </div>
            <div className="ag-hero__glass rounded-[14px] p-3.5 border border-neutral-200/60 dark:border-white/10 text-left">
              <p className="text-xs font-normal text-neutral-500 dark:text-neutral-400 mb-0.5">Pending Tarik</p>
              <p className="text-orange-600 dark:text-orange-300 mt-1">
                {hideSensitive ? '••••' : <AgAmount value={pendingWithdrawTotal} size="md" showDecimals={false} />}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowWithdrawForm(true)}
            disabled={(wallet?.balance ?? 0) < 10000}
            className="ag-hero__pill-cta ag-press ag-ripple disabled:opacity-45"
          >
            <ArrowUpRight size={18} />
            Tarik Dana
          </button>
        </div>
      </div>

      {/* v2.44.0: pengingat foto verifikasi. Muncul setelah transaksi
          pertama atau saat sudah ada saldo, karena di situlah foto dibutuhkan. */}
      {kyc && !kyc.complete && (kyc.first_transaction_done || (wallet?.balance ?? 0) > 0) && (
        <div className="mx-4 mt-4 ag-rise">
          <button
            type="button"
            onClick={() => setShowKycSheet(true)}
            className="ag-press flex w-full items-center gap-3 rounded-2xl border border-ds-amber/30 bg-ds-amber/10 p-4 text-left"
          >
            <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-ds-amber/20 text-ds-amber">
              <AgIcon name="camera" size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-ds-ink">Lengkapi foto verifikasi</span>
              <span className="block text-2xs leading-relaxed text-ds-ink3">
                {kyc.missing.length} dari 3 foto belum ada. Komisi baru bisa dicairkan setelah lengkap.
              </span>
            </span>
            <AgIcon name="chevron" size={16} />
          </button>
        </div>
      )}
      <AgentKycSheet
        open={showKycSheet}
        reason="reminder"
        onClose={() => { setShowKycSheet(false); getAgentKycStatus().then(setKyc).catch(() => {}); }}
      />

      {/* Registered accounts summary */}
      {savedAccounts.length > 0 && (
        <AgSection title="Rekening Terdaftar" className="mt-6" index={0}>
          <div className="ag-stagger space-y-2 px-4">
            {savedAccounts.map((acc, idx) => (
              <AgGlass key={idx} className="flex items-center gap-3 px-4 py-3">
                <span className="ag-tile h-10 w-10 shrink-0"><ModuleIcon id="bank" glyph="bank" size={22} /></span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate ag-num" style={{ color: 'var(--ag-ink)' }}>
                    {acc.bank_code} · {hideSensitive ? maskAccountNumber(acc.account_number) : acc.account_number}
                  </p>
                  <p className="ag-caption truncate">{acc.account_holder_name}{acc.label ? ` · ${acc.label}` : ''}</p>
                </div>
                <button type="button" onClick={() => handleDeleteAccount(idx)} className="ag-iconbtn ag-press shrink-0" aria-label="Hapus rekening">
                  <AgIcon name="close" size={16} strokeWidth={2} />
                </button>
              </AgGlass>
            ))}
          </div>
        </AgSection>
      )}

      {/* Animated Segmented Tabs */}
      <div className="mx-4 mt-6">
        <AgSegmentedTabs
          options={tabOptions}
          value={tab}
          onChange={setTab}
          variant="bar"
          layoutId="ag-wallet-tabs"
        />
      </div>

      {/* Ledger */}
      {tab === 'ledger' && (
        <AgSection
          title="Riwayat Mutasi"
          className="mt-5"
          index={1}
          action={txns.length > 0 ? { label: 'CSV', onClick: exportLedgerCsv } : undefined}
        >
          <div className="px-4">
            <AgGlass className="overflow-hidden">
              {txns.length === 0 && (
                <AgEmpty icon="wallet" title="Belum ada transaksi" body="Riwayat mutasi dompet akan tampil di sini." />
              )}
              {txns.map(tx => (
                <div key={tx.id} className="ag-row" style={{ borderBottom: '1px solid var(--ag-hairline)' }}>
                  <span className="ag-tile h-9 w-9 shrink-0" style={{ borderRadius: 12 }}>
                    <AgIcon name={tx.amount > 0 ? 'download' : 'withdraw'} size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium" style={{ color: 'var(--ag-ink)' }}>{tx.description ?? tx.type}</span>
                    <span className="ag-caption mt-0.5 block truncate">{new Date(tx.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  </span>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold ag-num" style={{ color: tx.amount > 0 ? 'var(--spc-success)' : 'var(--ag-amber,#F59E0B)' }}>
                      {tx.amount > 0 ? '+' : ''}{IDR(tx.amount)}
                    </p>
                    <p className="ag-caption ag-num">{hideSensitive ? '••••' : IDR(tx.balance_after)}</p>
                  </div>
                </div>
              ))}
            </AgGlass>
          </div>
        </AgSection>
      )}

      {/* Withdrawals */}
      {tab === 'withdrawals' && (
        <AgSection title="Riwayat Penarikan" className="mt-5" index={1}>
          <div className="px-4">
            {withdrawals.length === 0 && (
              <AgEmpty icon="wallet" title="Belum ada riwayat penarikan" body="Ajukan penarikan dana dan pantau statusnya di sini." />
            )}
            <div className="space-y-3">
              {withdrawals.map(wd => {
                const { label } = statusBadge(wd.status);
                const isPending = wd.status?.startsWith('PENDING');
                const tone = isPending ? 'spark' : wd.status === 'DISBURSED' ? 'green' : wd.status?.includes('REJECTED') ? 'danger' : 'mute';
                return (
                  <AgGlass key={wd.id} className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="ag-tile h-10 w-10 shrink-0"><ModuleIcon id="bank" glyph="bank" size={22} /></span>
                        <div>
                          <p className="text-sm font-semibold ag-num" style={{ color: 'var(--ag-ink)' }}>
                            {wd.bank_code} · {hideSensitive ? maskAccountNumber(wd.account_number) : wd.account_number}
                          </p>
                          <p className="ag-caption">{wd.account_holder_name}</p>
                        </div>
                      </div>
                      <AgChip tone={tone as any}>{label}</AgChip>
                    </div>
                    <div className="flex justify-between items-end pt-2" style={{ borderTop: '1px solid var(--ag-hairline)' }}>
                      <div className="ag-caption space-y-0.5">
                        <p className="ag-num">Diminta: {IDR(wd.amount)}</p>
                        <p className="ag-num">Biaya: {IDR(wd.xendit_fee)} · Diterima: {IDR(wd.net_amount)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold ag-num" style={{ color: 'var(--ag-ink)' }}>{IDR(wd.net_amount)}</p>
                        <p className="ag-caption">{new Date(wd.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                      </div>
                    </div>
                    {wd.rejection_reason && (
                      <p className="ag-caption rounded-xl px-3 py-2" style={{ background: 'var(--ag-red-bg,rgba(239,68,68,0.08))', color: 'var(--ag-red,#EF4444)' }}>Alasan ditolak: {wd.rejection_reason}</p>
                    )}
                    {wd.scheduled_disburse_at && wd.status !== 'DISBURSED' && (
                      <p className="ag-caption flex items-center gap-1.5">
                        <AgIcon name="history" size={11} />
                        Dijadwalkan cair: {new Date(wd.scheduled_disburse_at).toLocaleString('id-ID')}
                      </p>
                    )}
                  </AgGlass>
                );
              })}
            </div>
          </div>
        </AgSection>
      )}

      {/* Accounts tab — manage saved bank accounts */}
      {tab === 'accounts' && (
        <div className="space-y-3 mx-4 mt-5">
          {savedAccounts.length === 0 ? (
            <div className="text-center py-12 text-ds-ink3 text-sm">
              <ModuleIcon id="bank" glyph="bank" size={56} className="mx-auto mb-3 opacity-80" />
              <p>Belum ada rekening tersimpan</p>
              <p className="text-2xs mt-1">Tambahkan rekening untuk memudahkan penarikan</p>
            </div>
          ) : (
            savedAccounts.map((acc, idx) => (
              <div key={idx} className="ag-glass flex items-center gap-3 p-4 rounded-2xl">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white flex items-center justify-center">
                  <ModuleIcon id="bank" glyph="bank" size={30} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-ds-ink ag-num truncate">
                    {acc.bank_code} · {hideSensitive ? maskAccountNumber(acc.account_number) : acc.account_number}
                  </p>
                  <p className="text-2xs text-ds-ink3 truncate">{acc.account_holder_name}{acc.label ? ` · ${acc.label}` : ''}</p>
                </div>
                <button type="button" onClick={() => handleDeleteAccount(idx)} aria-label="Hapus rekening" className="ag-press p-2 rounded-xl text-ds-ink3 hover:text-ds-red transition-colors">
                  <XCircle size={16} />
                </button>
              </div>
            ))
          )}
          {/* Add new account form */}
          <div className="p-4 rounded-2xl border border-dashed border-ds-border space-y-3">
            <p className="text-2xs font-bold text-ds-ink3">Tambah Rekening Baru</p>
            <select className="w-full bg-ds-card border border-ds-border rounded-xl h-12 px-4 text-base font-semibold text-ds-ink outline-none focus:border-brand-500" value={newBankCode} onChange={e => setNewBankCode(e.target.value)}>
              <option value="">Pilih Bank</option>
              {BANKS.map(b => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
            <input className="w-full h-12 px-4 rounded-xl border border-ds-border bg-ds-card text-ds-ink text-base focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 outline-none transition ag-num" inputMode="numeric" placeholder="Nomor Rekening" value={newAccNum} onChange={e => setNewAccNum(e.target.value.replace(/\D/g, ''))} />
            <input className="w-full h-12 px-4 rounded-xl border border-ds-border bg-ds-card text-ds-ink text-base focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 outline-none transition" placeholder="Nama Pemegang Rekening" value={newAccName} onChange={e => setNewAccName(e.target.value)} />
            {newBankCode && newAccNum.trim().length >= 6 && newAccName.trim().length >= 2 && (
              <AgButton
                variant="primary"
                onClick={() => {
                  handleSaveAccount({ bank_code: newBankCode, account_number: newAccNum.trim(), account_holder_name: newAccName.trim() });
                  setNewBankCode(''); setNewAccNum(''); setNewAccName('');
                }}
                className="w-full"
              >
                <CheckCircle2 size={16} /> Simpan Rekening
              </AgButton>
            )}
          </div>
          {txns.length > 0 && (
            <button type="button" onClick={exportLedgerCsv} className="ag-press w-full py-2.5 text-xs font-semibold text-brand-700 dark:text-brand-300 flex items-center justify-center gap-1.5">
              <Download size={13} /> Unduh Mutasi CSV
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default AgentWalletView;
