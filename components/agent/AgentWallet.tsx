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
import { AgGlass, AgEmpty, AgChip, AgPageHeader, AgButton, AgBottomSheet, AgSegmentedTabs, AgAmount, type AgTabOption } from './ui/kit';
import AgIcon from './ui/AgIcon';
import { AgArt } from './ui/art';
import AgentKycSheet from './AgentKycSheet';
import WithdrawPinSheet, { type PinRejection } from './WithdrawPinSheet';
import { getAgentKycStatus, type AgentKycStatus } from '../../services/agentKyc';
import {
  BANK_OPTIONS as BANKS, bankName, loadDeviceAccounts, saveDeviceAccounts, mergeAccounts,
  accountKey, loadHiddenAccountKeys, hideAccountKey, matchHolderName, WALLET_TAB_HINT_KEY,
  type SavedBankAccount, type NameMatch,
} from '../../services/agentBankAccounts';


/** Pesan kecocokan nama rekening dengan nama akun. Tidak memblokir pencairan. */
const NameMatchNote: React.FC<{ holder: string; profileName?: string; compact?: boolean }> = ({ holder, profileName, compact }) => {
  if (!profileName || !holder.trim()) return null;
  const m: NameMatch = matchHolderName(holder, profileName);
  if (m === 'match') {
    return compact ? null : (
      <p className="text-2xs font-semibold flex items-center gap-1" style={{ color: 'var(--spc-success)' }}>
        <CheckCircle2 size={11} /> Nama rekening sama dengan nama akun
      </p>
    );
  }
  if (m === 'unknown') return null;
  return (
    <p className="text-2xs text-ds-amber flex items-start gap-1 leading-relaxed">
      <AlertCircle size={11} className="mt-0.5 shrink-0" />
      <span>
        {m === 'partial' ? 'Nama rekening mirip, tapi tidak sama persis' : 'Nama rekening berbeda'} dengan nama akun ({profileName}).
        {' '}Pencairan tetap bisa diajukan, dan tim Keuangan akan mencocokkannya dengan foto buku tabungan.
      </span>
    </p>
  );
};

const IDR = (n: number) => 'Rp ' + Math.abs(n).toLocaleString('id-ID');

type WithdrawalTone = 'green' | 'spark' | 'mute' | 'danger';

/** Label dan warna status penarikan. Tahap persetujuan biasa memakai satu
 *  warna (menunggu), merah hanya untuk gagal atau ditolak. */
const withdrawalStatus = (status: string): { label: string; tone: WithdrawalTone } => {
  const map: Record<string, { label: string; tone: WithdrawalTone }> = {
    PENDING_L1: { label: 'Menunggu persetujuan 1', tone: 'spark' },
    PENDING_L2: { label: 'Menunggu persetujuan 2', tone: 'spark' },
    PENDING_L3: { label: 'Menunggu persetujuan 3', tone: 'spark' },
    APPROVED:   { label: 'Disetujui', tone: 'green' },
    PROCESSING: { label: 'Sedang ditransfer', tone: 'green' },
    DISBURSED:  { label: 'Sudah cair', tone: 'green' },
    FAILED:     { label: 'Gagal', tone: 'danger' },
    REJECTED:   { label: 'Ditolak', tone: 'danger' },
    CANCELLED:  { label: 'Dibatalkan', tone: 'mute' },
  };
  return map[status] ?? { label: status, tone: 'mute' };
};

type SavedAccount = SavedBankAccount;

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
        <ol className="ag-wd-terms">
          {[
            <>Biaya transfer <b>{IDR(fee)}</b> per penarikan.</>,
            <>Minimal penarikan <b>Rp 10.000</b>.</>,
            <>Dana cair <b>1 sampai 3 hari kerja</b> setelah semua persetujuan.</>,
            <>Di atas <b>Rp 10 juta</b> perlu persetujuan L1 dan L2.</>,
            <>Di atas <b>Rp 25 juta</b> perlu persetujuan L1, L2 dan L3, lalu cair 24 jam kemudian.</>,
            <>Dana hanya dikirim ke rekening atas nama agen.</>,
            <>SurePath tidak bertanggung jawab atas salah ketik data rekening.</>,
          ].map((line, i) => (
            <li key={i}>
              <span className="ag-wd-terms__num ag-num" aria-hidden="true">{i + 1}</span>
              <span>{line}</span>
            </li>
          ))}
        </ol>
        <div className="ag-wd-summary">
          <div className="ag-wd-summary__row"><span>Jumlah penarikan</span><span className="ag-num">{IDR(amount)}</span></div>
          <div className="ag-wd-summary__row"><span>Biaya transfer</span><span className="ag-num">−{IDR(fee)}</span></div>
          <div className="ag-wd-summary__row ag-wd-summary__row--total"><span>Diterima di rekening</span><span className="ag-num">{IDR(Math.max(0, amount - fee))}</span></div>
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
  const [showPin, setShowPin] = useState(false);
  const [addingNew, setAddingNew] = useState(savedAccounts.length === 0);
  // Rekening terakhir dipakai langsung terpilih, supaya Mitra tinggal isi jumlah.
  useEffect(() => {
    const first = savedAccounts[0];
    if (first && !bankCode && !accNum) {
      setBankCode(first.bank_code);
      setAccNum(first.account_number);
      setAccName(first.account_holder_name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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

  /** Galat PIN dikembalikan ke lembar PIN; sisanya ditampilkan di formulir. */
  const doSubmit = async (pin: string): Promise<PinRejection | null> => {
    setErr('');
    setLoading(true);
    try {
      const res = await requestWithdrawal({
        amount: amt,
        bank_code: bankCode,
        account_number: accNum.trim(),
        account_holder_name: accName.trim(),
        pin,
      });
      if (res.code?.startsWith('PIN_')) return { code: res.code, error: res.error ?? 'PIN belum benar. Coba lagi.' };
      setShowPin(false);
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
      setShowPin(false);
      setErr('Permintaan penarikan tidak berhasil. Periksa koneksi dan coba kembali.');
    } finally {
      setLoading(false);
    }
    return null;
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
        onAccept={() => { setShowTnC(false); setShowPin(true); }}
        onCancel={() => setShowTnC(false)}
      />
      <WithdrawPinSheet open={showPin} amountLabel={IDR(amt)} onSubmit={doSubmit} onClose={() => setShowPin(false)} />
      <AgentKycSheet
        open={showKyc}
        reason="withdrawal"
        onClose={() => setShowKyc(false)}
        onComplete={() => { setShowKyc(false); setKycComplete(true); setShowTnC(true); }}
      />
      <div className="space-y-6 px-4">
        <div className="ag-wd-balance ag-rise">
          <span className="ag-wd-balance__label">Saldo yang bisa ditarik</span>
          <span className="ag-wd-balance__value ag-num">{IDR(balance)}</span>
        </div>

        {/* Jumlah penarikan */}
        <section aria-labelledby="wd-amount-label" className="space-y-2.5">
          <label id="wd-amount-label" htmlFor="wd-amount" className="ag-wd-label">Jumlah penarikan</label>
          <div className="ag-glass rounded-[22px] p-4 space-y-3.5">
            <div className="ag-wd-amount">
              <span className="ag-wd-amount__cur">Rp</span>
              <input
                id="wd-amount"
                className="ag-wd-amount__input ag-num"
                inputMode="numeric"
                placeholder="0"
                autoComplete="off"
                value={amount ? parseInt(amount.replace(/\D/g, '') || '0').toLocaleString('id-ID') : ''}
                onChange={e => setAmount(e.target.value.replace(/\D/g, ''))}
              />
            </div>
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
                    className="ag-press ag-wd-preset"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
            <div className="ag-wd-summary">
              <div className="ag-wd-summary__row"><span>Biaya transfer</span><span className="ag-num">−{IDR(fee)}</span></div>
              <div className="ag-wd-summary__row ag-wd-summary__row--total"><span>Diterima di rekening</span><span className="ag-num">{amt > fee ? IDR(net) : IDR(0)}</span></div>
            </div>
          </div>
          {needsL2 && (
            <div role="note" className="ag-wd-note">
              <Info size={15} className="mt-0.5 shrink-0" />
              <p>
                {needsL3
                  ? 'Di atas Rp 25 juta perlu tiga tahap persetujuan (L1, L2 dan L3). Dana cair 24 jam setelah semuanya setuju.'
                  : 'Di atas Rp 10 juta perlu dua tahap persetujuan (L1 dan L2).'}
              </p>
            </div>
          )}
        </section>

        {/* Rekening tujuan */}
        <section aria-labelledby="wd-account-label" className="space-y-2.5">
          <p id="wd-account-label" className="ag-wd-label">Rekening tujuan</p>
          {savedAccounts.length > 0 && (
            <div className="space-y-2">
              {savedAccounts.map((acc, idx) => {
                const selected = bankCode === acc.bank_code && accNum === acc.account_number;
                return (
                  <div key={accountKey(acc)} className={`ag-wd-account${selected ? ' is-selected' : ''}`}>
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => fillAccount(acc)} aria-pressed={selected}>
                      <span className="ag-tile h-10 w-10 shrink-0"><ModuleIcon id="bank" glyph="bank" size={22} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-ds-ink ag-num">{bankName(acc.bank_code)} · {maskAccountNumber(acc.account_number)}</span>
                        <span className="block truncate text-2xs text-ds-ink3">a.n. {acc.account_holder_name}{acc.label ? ` · ${acc.label}` : ''}{acc.source === 'history' ? ' · pernah dipakai' : ''}</span>
                      </span>
                      <span className="ag-wd-account__radio" aria-hidden="true">{selected && <CheckCircle2 size={18} />}</span>
                    </button>
                    <button type="button" onClick={() => onDeleteAccount(idx)} aria-label={`Hapus rekening ${bankName(acc.bank_code)}`} className="ag-press rounded-xl p-1.5 text-ds-ink3 hover:text-ds-red transition-colors">
                      <XCircle size={15} />
                    </button>
                  </div>
                );
              })}
              {!addingNew && accName && <NameMatchNote holder={accName} profileName={profileName} compact />}
              {!addingNew && (
                <button
                  type="button"
                  onClick={() => { setBankCode(''); setAccNum(''); setAccName(''); setAccLabel(''); setAddingNew(true); }}
                  className="ag-press ag-wd-add"
                >
                  + Tambah rekening baru
                </button>
              )}
            </div>
          )}

          {addingNew && (
            <div className="ag-glass rounded-[22px] p-4 space-y-3">
              <p className="text-xs font-bold text-ds-ink">Rekening baru</p>
              <select className="ag-wd-field font-semibold" aria-label="Bank" value={bankCode} onChange={e => setBankCode(e.target.value)}>
                <option value="">Pilih bank</option>
                {BANKS.map(b => <option key={b.code} value={b.code}>{b.name}</option>)}
              </select>
              <input className="ag-wd-field ag-num" aria-label="Nomor rekening" inputMode="numeric" placeholder="Nomor rekening" value={accNum} onChange={e => setAccNum(e.target.value.replace(/\D/g, ''))} />
              <input className="ag-wd-field" aria-label="Nama pemilik rekening" placeholder="Nama pemilik (sesuai buku tabungan)" value={accName} onChange={e => setAccName(e.target.value)} />
              <input className="ag-wd-field" aria-label="Label rekening" placeholder='Label (opsional, cth: "Rekening utama")' value={accLabel} onChange={e => setAccLabel(e.target.value)} />
              <NameMatchNote holder={accName} profileName={profileName} />
              {bankCode && accNum.trim() && accName.trim() && (
                <AgButton
                  variant="primary"
                  onClick={() => {
                    onSaveAccount({ bank_code: bankCode, account_number: accNum.trim(), account_holder_name: accName.trim(), label: accLabel.trim() || undefined });
                    setBankCode(''); setAccNum(''); setAccName(''); setAccLabel(''); setAddingNew(false);
                  }}
                  className="w-full mt-1"
                >
                  <CheckCircle2 size={14} />
                  Simpan rekening
                </AgButton>
              )}
            </div>
          )}
        </section>

        {coinBalance > 0 && (
          <div role="note" className="ag-wd-note ag-wd-note--muted">
            <Info size={15} className="mt-0.5 shrink-0" />
            <p>
              Kamu punya <b className="ag-num">{coinBalance.toLocaleString('id-ID')} koin</b>. Penukaran koin ke rekening sedang dihentikan sementara supaya catatan saldo tetap akurat. Koin tetap tersimpan dan tidak ikut ditarik.
            </p>
          </div>
        )}

        {err && <p role="alert" ref={errShake.ref} className="text-xs text-ds-red font-bold px-1">{err}</p>}

        <div className="flex gap-3">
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

type WalletTab = 'ledger' | 'withdrawals' | 'accounts';

const AgentWalletView: React.FC = () => {
  const [wallet, setWallet] = useState<AgentWallet | null>(null);
  const [txns, setTxns] = useState<WalletTransaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [tab, setTab] = useState<WalletTab>(() => {
    try {
      const hint = sessionStorage.getItem(WALLET_TAB_HINT_KEY);
      sessionStorage.removeItem(WALLET_TAB_HINT_KEY);
      return hint === 'accounts' || hint === 'withdrawals' ? hint : 'ledger';
    } catch { return 'ledger'; }
  });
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
  // v2.51.0: rekening di HP digabung dengan rekening dari riwayat penarikan,
  // jadi tetap terlihat walau aplikasi sudah ditutup.
  const [deviceAccounts, setDeviceAccounts] = useState<SavedAccount[]>(() => loadDeviceAccounts());
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => loadHiddenAccountKeys());
  const savedAccounts = useMemo(
    () => mergeAccounts(deviceAccounts, withdrawals, hiddenKeys),
    [deviceAccounts, withdrawals, hiddenKeys],
  );

  const profileName: string | undefined = (() => {
    try {
      return JSON.parse(sessionStorage.getItem('SUREPATH_SESSION') || '{}')?.name;
    } catch {
      return undefined;
    }
  })();

  const handleSaveAccount = (account: SavedAccount) => {
    const k = accountKey(account);
    const updated = [{ ...account, source: 'device' as const }, ...deviceAccounts.filter(a => accountKey(a) !== k)];
    saveDeviceAccounts(updated);
    setDeviceAccounts(updated);
  };

  const handleDeleteAccount = (idx: number) => {
    const target = savedAccounts[idx];
    if (!target) return;
    const k = accountKey(target);
    const updated = deviceAccounts.filter(a => accountKey(a) !== k);
    saveDeviceAccounts(updated);
    setDeviceAccounts(updated);
    // Rekening dari riwayat penarikan hanya disembunyikan dari daftar di HP ini.
    hideAccountKey(k);
    setHiddenKeys(loadHiddenAccountKeys());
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
        <div className="ag-dna-vault ag-dna-vault--skel space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
              <div className="ag-skel h-3.5 w-28 rounded-full" />
              <div className="ag-skel h-9 w-48 rounded-xl" />
              <div className="ag-skel h-3 w-40 rounded-full" />
            </div>
            <div className="ag-skel h-16 w-16 shrink-0" style={{ borderRadius: '40%' }} />
          </div>
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="ag-skel h-14 rounded-[18px]" />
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

  const pendingWithdrawals = withdrawals.filter(w => w.status?.startsWith('PENDING'));
  const pendingWithdrawTotal = pendingWithdrawals.reduce((s, w) => s + (w.amount ?? 0), 0);
  const balance = wallet?.balance ?? 0;
  const canWithdraw = balance >= 10_000;

  return (
    <div className="min-h-screen pb-28">
      {/* v2.56.0: kartu saldo memakai baris bertumpuk seperti Ringkasan komisi
          di layar Komisi. Emas hanya untuk dana yang masih menunggu. */}
      <section aria-label="Saldo dompet" className="ag-rise mx-4 mt-4 ag-dna-vault">
        <span className="ag-dna-vault__sheen" aria-hidden="true" />
        <div className="relative z-10">
          <div className="flex justify-between items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="ag-dna-vault__eyebrow">Saldo tersedia</span>
                <button
                  type="button"
                  onClick={() => setHideSensitive(v => !v)}
                  aria-label={hideSensitive ? 'Tampilkan angka saldo dan rekening' : 'Sembunyikan angka saldo dan rekening'}
                  aria-pressed={hideSensitive}
                  className="ag-press ag-dna-vault__eye"
                >
                  {hideSensitive ? <Eye size={15} /> : <EyeOff size={15} />}
                </button>
              </div>
              <h2 className="ag-display ag-dna-vault__amount tracking-tight mt-2">
                {hideSensitive ? 'Rp •••••••' : <AgAmount value={balance} size="xl" />}
              </h2>
              <p className="ag-dna-vault__meta mt-1.5 ag-num">
                Dompet komisi Mitra{coinBalance > 0 ? ` · ${hideSensitive ? '•••' : coinBalance.toLocaleString('id-ID')} koin` : ''}
              </p>
            </div>
            <div className="shrink-0 -mr-1 -mt-1">
              <AgArt name="hero-wallet" width={72} className="pointer-events-none select-none drop-shadow-md" />
            </div>
          </div>

          <div className="mt-5 space-y-2">
            <div className="ag-dna-vault__stat flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="ag-dna-vault__label">Menunggu dicairkan</p>
                <p className="ag-dna-vault__label mt-0.5">{pendingWithdrawals.length} pengajuan</p>
              </div>
              <p className="ag-dna-vault__value ag-dna-vault__value--gold shrink-0">
                {hideSensitive ? '••••' : <AgAmount value={pendingWithdrawTotal} size="md" showDecimals={false} />}
              </p>
            </div>
            <div className="ag-dna-vault__stat flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="ag-dna-vault__label">Total komisi masuk</p>
                <p className="ag-dna-vault__label mt-0.5">Sejak akun dibuat</p>
              </div>
              <p className="ag-dna-vault__value shrink-0">
                {hideSensitive ? '••••' : <AgAmount value={wallet?.total_earned ?? 0} size="md" showDecimals={false} />}
              </p>
            </div>
            <div className="ag-dna-vault__stat flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="ag-dna-vault__label">Total sudah ditarik</p>
                <p className="ag-dna-vault__label mt-0.5">Ke rekening kamu</p>
              </div>
              <p className="ag-dna-vault__value shrink-0">
                {hideSensitive ? '••••' : <AgAmount value={wallet?.total_withdrawn ?? 0} size="md" showDecimals={false} />}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowWithdrawForm(true)}
            disabled={!canWithdraw}
            className="ag-dna-vault__cta ag-wallet__cta ag-press ag-ripple"
          >
            <ArrowUpRight size={18} />
            Tarik dana
          </button>
          {!canWithdraw && (
            <p className="ag-dna-vault__meta mt-2 text-center">Minimal penarikan Rp 10.000</p>
          )}
        </div>
      </section>

      {/* v2.51.0: rekening pencairan selalu terlihat di bawah kartu saldo. */}
      <div className="mx-4 mt-3 ag-rise" style={{ ['--i' as string]: 1 }}>
        <button
          type="button"
          onClick={() => setTab('accounts')}
          className="ag-press ag-glass flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left"
          aria-label="Kelola rekening pencairan"
        >
          <span className="ag-tile h-10 w-10 shrink-0"><ModuleIcon id="bank" glyph="bank" size={24} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-2xs font-semibold text-ds-ink3">Rekening pencairan</span>
            {savedAccounts[0] ? (
              <>
                <span className="block truncate text-sm font-bold text-ds-ink ag-num">
                  {bankName(savedAccounts[0].bank_code)} · {maskAccountNumber(savedAccounts[0].account_number)}
                </span>
                <span className="block truncate text-2xs text-ds-ink3">
                  a.n. {savedAccounts[0].account_holder_name}
                  {savedAccounts.length > 1 ? ` · +${savedAccounts.length - 1} rekening lain` : ''}
                </span>
              </>
            ) : (
              <span className="block text-sm font-bold text-ds-ink">Belum ada rekening, tambahkan dulu</span>
            )}
          </span>
          <span className="text-xs font-bold text-brand-700 dark:text-brand-300 shrink-0">{savedAccounts[0] ? 'Kelola' : 'Tambah'}</span>
        </button>
      </div>

      {/* v2.44.0: pengingat foto verifikasi. Muncul setelah transaksi
          pertama atau saat sudah ada saldo, karena di situlah foto dibutuhkan. */}
      {kyc && !kyc.complete && (kyc.first_transaction_done || (wallet?.balance ?? 0) > 0) && (
        <div className="mx-4 mt-3 ag-rise">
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
        <section aria-label="Riwayat mutasi" className="ag-rise ag-wallet-panel mx-4 mt-4" style={{ ['--i' as string]: 1 }}>
          {txns.length > 0 && (
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
              <p className="ag-caption">{txns.length} mutasi terakhir</p>
              <button type="button" onClick={exportLedgerCsv} className="ag-press flex items-center gap-1 text-xs font-bold text-brand-700 dark:text-brand-300">
                <Download size={13} /> Unduh CSV
              </button>
            </div>
          )}
          <AgGlass className="overflow-hidden">
            {txns.length === 0 && (
              <AgEmpty icon="wallet" title="Belum ada mutasi" body="Komisi yang masuk dan dana yang kamu tarik akan tampil di sini." />
            )}
            {txns.map((tx, i) => {
              const incoming = tx.amount > 0;
              return (
                <div key={tx.id} className="ag-row" style={i < txns.length - 1 ? { borderBottom: '1px solid var(--ag-hairline)' } : undefined}>
                  <span className="ag-tile h-9 w-9 shrink-0">
                    <AgIcon name={incoming ? 'download' : 'withdraw'} size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium" style={{ color: 'var(--ag-ink)' }}>{tx.description ?? tx.type}</span>
                    <span className="ag-caption mt-0.5 block truncate">{new Date(tx.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  </span>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold ag-num" style={{ color: incoming ? 'var(--spc-success)' : 'var(--ag-ink)' }}>
                      {incoming ? '+' : '−'}{IDR(tx.amount)}
                    </p>
                    <p className="ag-caption ag-num">Saldo {hideSensitive ? '••••' : IDR(tx.balance_after)}</p>
                  </div>
                </div>
              );
            })}
          </AgGlass>
        </section>
      )}

      {/* Withdrawals */}
      {tab === 'withdrawals' && (
        <section aria-label="Riwayat penarikan" className="ag-rise ag-wallet-panel mx-4 mt-4 space-y-2.5" style={{ ['--i' as string]: 1 }}>
          {withdrawals.length === 0 && (
            <AgGlass>
              <AgEmpty icon="wallet" title="Belum ada penarikan" body="Setelah kamu menarik dana, statusnya bisa dipantau di sini." />
            </AgGlass>
          )}
          {withdrawals.map(wd => {
            const { label, tone } = withdrawalStatus(wd.status);
            return (
              <AgGlass key={wd.id} className="p-4">
                <div className="flex items-start gap-3">
                  <span className="ag-tile h-10 w-10 shrink-0"><ModuleIcon id="bank" glyph="bank" size={22} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold ag-num" style={{ color: 'var(--ag-ink)' }}>
                      {bankName(wd.bank_code)} · {hideSensitive ? maskAccountNumber(wd.account_number) : wd.account_number}
                    </p>
                    <p className="ag-caption truncate">a.n. {wd.account_holder_name}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold ag-num" style={{ color: 'var(--ag-ink)' }}>{IDR(wd.net_amount)}</p>
                    <p className="ag-caption">{new Date(wd.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 pt-3" style={{ borderTop: '1px solid var(--ag-hairline)' }}>
                  <AgChip tone={tone}>{label}</AgChip>
                  <p className="ag-caption ag-num text-right">Diminta {IDR(wd.amount)} · Biaya {IDR(wd.xendit_fee)}</p>
                </div>
                {wd.rejection_reason && (
                  <p className="ag-caption mt-2.5 rounded-xl px-3 py-2" style={{ background: 'var(--spc-danger-tint)', color: 'var(--spc-danger)' }}>Alasan ditolak: {wd.rejection_reason}</p>
                )}
                {wd.scheduled_disburse_at && wd.status !== 'DISBURSED' && (
                  <p className="ag-caption mt-2.5 flex items-center gap-1.5">
                    <AgIcon name="history" size={11} />
                    Dijadwalkan cair {new Date(wd.scheduled_disburse_at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </p>
                )}
              </AgGlass>
            );
          })}
        </section>
      )}

      {/* Accounts tab: rekening tersimpan dan tambah rekening */}
      {tab === 'accounts' && (
        <section aria-label="Rekening pencairan" className="ag-rise ag-wallet-panel mx-4 mt-4 space-y-2.5" style={{ ['--i' as string]: 1 }}>
          {savedAccounts.length === 0 ? (
            <AgGlass>
              <AgEmpty icon="wallet" title="Belum ada rekening" body="Tambahkan rekening atas nama kamu supaya penarikan berikutnya tinggal isi jumlah." />
            </AgGlass>
          ) : (
            savedAccounts.map((acc, idx) => (
              <div key={accountKey(acc)} className="ag-glass flex items-center gap-3 rounded-[22px] p-4">
                <span className="ag-tile h-11 w-11 shrink-0">
                  <ModuleIcon id="bank" glyph="bank" size={28} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-bold text-ds-ink ag-num">
                      {bankName(acc.bank_code)} · {hideSensitive ? maskAccountNumber(acc.account_number) : acc.account_number}
                    </p>
                    {idx === 0 && <AgChip className="shrink-0">Utama</AgChip>}
                  </div>
                  <p className="truncate text-2xs text-ds-ink3">
                    a.n. {acc.account_holder_name}{acc.label ? ` · ${acc.label}` : ''}{acc.source === 'history' ? ' · dari riwayat penarikan' : ''}
                  </p>
                  <div className="mt-1"><NameMatchNote holder={acc.account_holder_name} profileName={profileName} compact /></div>
                </div>
                <button type="button" onClick={() => handleDeleteAccount(idx)} aria-label={`Hapus rekening ${bankName(acc.bank_code)}`} className="ag-press p-2 rounded-xl text-ds-ink3 hover:text-ds-red transition-colors">
                  <XCircle size={16} />
                </button>
              </div>
            ))
          )}
          <div className="ag-glass rounded-[22px] p-4 space-y-3">
            <p className="text-xs font-bold text-ds-ink">Tambah rekening baru</p>
            <select className="ag-wd-field font-semibold" aria-label="Bank" value={newBankCode} onChange={e => setNewBankCode(e.target.value)}>
              <option value="">Pilih bank</option>
              {BANKS.map(b => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
            <input className="ag-wd-field ag-num" aria-label="Nomor rekening" inputMode="numeric" placeholder="Nomor rekening" value={newAccNum} onChange={e => setNewAccNum(e.target.value.replace(/\D/g, ''))} />
            <input className="ag-wd-field" aria-label="Nama pemilik rekening" placeholder="Nama pemilik (sesuai buku tabungan)" value={newAccName} onChange={e => setNewAccName(e.target.value)} />
            <NameMatchNote holder={newAccName} profileName={profileName} />
            {newBankCode && newAccNum.trim().length >= 6 && newAccName.trim().length >= 2 && (
              <AgButton
                variant="primary"
                onClick={() => {
                  handleSaveAccount({ bank_code: newBankCode, account_number: newAccNum.trim(), account_holder_name: newAccName.trim() });
                  setNewBankCode(''); setNewAccNum(''); setNewAccName('');
                }}
                className="w-full"
              >
                <CheckCircle2 size={16} /> Simpan rekening
              </AgButton>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

export default AgentWalletView;
