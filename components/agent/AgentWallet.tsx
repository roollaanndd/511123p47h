// Dompet dan Tarik dana (v2.77.0).
//
// Dulu Komisi dan Tarik dana dua layar yang hampir kembar: saldo yang sama,
// tombol yang sama, riwayat terpisah. Sekarang:
//   AgentWalletView  satu layar Dompet: siap ditarik, menunggu, lalu riwayat.
//   AgentWithdraw    formulir Tarik dana, dibuka dari tombolnya (#tarik-dana).
// Isi dan aturan WithdrawForm tidak berubah.
import React, { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { ArrowUpRight, CheckCircle2, XCircle, Info, Eye, EyeOff } from 'lucide-react';
import { requestWithdrawal } from '../../services/supabaseService';
import { maskAccountNumber, validateWithdrawalInput } from '../../services/agentSecurity';
import ModuleIcon from '../shared/ModuleIcon';
import { HoldToFill, Spinner, useShake } from '../ui';
import { AgPageHeader, AgButton, AgBottomSheet, AgSegmentedTabs, AgAmount, AgEmpty, AgGlass, AgLoadError, AgSkeleton, AgWalletSkeleton, heroAmountSize, type AgTabOption } from './ui/kit';
import BukitHero, { AgHeroStrata, useDayPart } from './ui/BukitHero';
import { useFocusBar } from './ui/focusBar';
import { useHideBalance } from './ui/hideBalance';
import AgIcon from './ui/AgIcon';
import AgentKycSheet from './AgentKycSheet';
import { getAgentKycStatus, type AgentKycStatus } from '../../services/agentKyc';
import {
  BANK_OPTIONS as BANKS, bankName, loadDeviceAccounts, saveDeviceAccounts, mergeAccounts,
  accountKey, loadHiddenAccountKeys, hideAccountKey, WALLET_TAB_HINT_KEY,
  type SavedBankAccount,
} from '../../services/agentBankAccounts';
import { clockLabel, isWithdrawalOpen } from '../../lib/dompet';
import { Language } from '../../types';
import { NameMatchNote } from './dompet/NameMatchNote';
import { useDompet } from './dompet/useDompet';
import { CommissionPanel, LedgerPanel, WithdrawalPanel, type CommissionFilter } from './dompet/DompetPanels';
import { AccountsSheet, CoinSheet, SimulatorSheet } from './dompet/DompetSheets';

const IDR = (n: number) => 'Rp ' + Math.abs(n).toLocaleString('id-ID');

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
                      <span className="shrink-0"><ModuleIcon id="bank" glyph="bank" size={40} /></span>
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
              Anda punya <b className="ag-num">{coinBalance.toLocaleString('id-ID')} koin</b>. Penukaran koin ke rekening sedang dihentikan sementara supaya catatan saldo tetap akurat. Koin tetap tersimpan dan tidak ikut ditarik.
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

/** Rekening di HP digabung dengan rekening dari riwayat penarikan (v2.51.0). */
function usePayoutAccounts(withdrawals: Parameters<typeof mergeAccounts>[1]) {
  const [device, setDevice] = useState<SavedAccount[]>(() => loadDeviceAccounts());
  const [hidden, setHidden] = useState<Set<string>>(() => loadHiddenAccountKeys());
  const accounts = useMemo(() => mergeAccounts(device, withdrawals, hidden), [device, withdrawals, hidden]);
  const save = (account: SavedAccount) => {
    const k = accountKey(account);
    const updated = [{ ...account, source: 'device' as const }, ...device.filter(a => accountKey(a) !== k)];
    saveDeviceAccounts(updated);
    setDevice(updated);
  };
  const remove = (idx: number) => {
    const target = accounts[idx];
    if (!target) return;
    const k = accountKey(target);
    const updated = device.filter(a => accountKey(a) !== k);
    saveDeviceAccounts(updated);
    setDevice(updated);
    // Rekening dari riwayat penarikan hanya disembunyikan dari daftar di HP ini.
    hideAccountKey(k);
    setHidden(loadHiddenAccountKeys());
  };
  return { accounts, save, remove };
}

const sessionName = (): string | undefined => {
  try { return JSON.parse(sessionStorage.getItem('SUREPATH_SESSION') || '{}')?.name; } catch { return undefined; }
};

const NO_WITHDRAWALS: never[] = [];
const MIN_WITHDRAWAL = 10_000;

/* ── Tarik dana ─────────────────────────────────────────────────────────── */
export const AgentWithdraw: React.FC<{ agentId: string; onNavigate: (tab: string) => void; onBack: () => void }> = ({ agentId, onNavigate, onBack }) => {
  const { data, phase, reload } = useDompet(agentId);
  const { accounts, save, remove } = usePayoutAccounts(data?.withdrawals ?? NO_WITHDRAWALS);
  const inBar = useFocusBar({ title: 'Tarik dana' });
  const balance = data?.wallet?.balance ?? 0;

  // Formulir hanya dibuka oleh saldo yang baru saja dibaca dari server, dan
  // tetap terbuka selama layar ini hidup supaya isiannya tidak hilang.
  const [opened, setOpened] = useState(false);
  useEffect(() => { if (phase === 'fresh') setOpened(true); }, [phase]);

  return (
    <div className="space-y-5 pb-24 pt-2">
      {!inBar && <AgPageHeader title="Tarik dana" onBack={onBack} />}
      {!opened ? (
        phase === 'failed' ? (
          <AgLoadError className="mx-4" title="Saldo belum bisa dipastikan" body="Penarikan dibuka lagi setelah saldo berhasil dibaca. Periksa koneksi, lalu coba lagi." onRetry={() => void reload()} />
        ) : (
          <div role="status" aria-label="Memuat saldo…" className="space-y-5 px-4" data-skeleton="true">
            <AgSkeleton className="h-16 w-full" style={{ borderRadius: 20 }} />
            <AgSkeleton className="h-56 w-full" style={{ borderRadius: 22 }} />
            <AgSkeleton className="h-20 w-full" style={{ borderRadius: 20 }} />
          </div>
        )
      ) : balance < MIN_WITHDRAWAL ? (
        <AgGlass className="mx-4 overflow-hidden">
          <AgEmpty scene="komisi" title="Saldo belum cukup untuk ditarik" body={`Minimal penarikan Rp 10.000. Saldo Anda sekarang ${IDR(balance)}.`} action={{ label: 'Buka Dompet', onClick: () => onNavigate('commission') }} />
        </AgGlass>
      ) : (
        <WithdrawForm
          balance={balance}
          coinBalance={data?.coins ?? 0}
          onSuccess={() => {
            try { sessionStorage.setItem(WALLET_TAB_HINT_KEY, 'sent'); } catch { /* mode privat */ }
            onNavigate('commission');
          }}
          onCancel={onBack}
          savedAccounts={accounts}
          onSaveAccount={save}
          onDeleteAccount={remove}
          profileName={sessionName()}
        />
      )}
    </div>
  );
};

/* ── Dompet ─────────────────────────────────────────────────────────────── */
type WalletTab = 'ledger' | 'commissions' | 'withdrawals';

const readHint = (): string | null => {
  try {
    const hint = sessionStorage.getItem(WALLET_TAB_HINT_KEY);
    sessionStorage.removeItem(WALLET_TAB_HINT_KEY);
    return hint;
  } catch { return null; }
};

const AgentWalletView: React.FC<{
  agentId: string;
  lang: Language;
  onNavigate: (tab: string) => void;
  /** Kabar dari portal, tampil di bawah kepala layar. */
  notices?: React.ReactNode;
}> = ({ agentId, lang, onNavigate, notices }) => {
  const en = lang === Language.EN;
  const t = useCallback((enText: string, idText: string) => (en ? enText : idText), [en]);
  const { data, at, phase, reload } = useDompet(agentId);
  const { accounts, save, remove } = usePayoutAccounts(data?.withdrawals ?? NO_WITHDRAWALS);
  const dayPart = useDayPart();
  const [hidden, toggleHidden] = useHideBalance();
  const [hint] = useState(readHint);
  const [tab, setTab] = useState<WalletTab>(hint === 'withdrawals' || hint === 'sent' ? 'withdrawals' : 'ledger');
  const [filter, setFilter] = useState<CommissionFilter>('all');
  const [sheet, setSheet] = useState<'accounts' | 'coins' | 'simulator' | null>(hint === 'accounts' ? 'accounts' : null);
  const [kyc, setKyc] = useState<AgentKycStatus | null>(null);
  const [showKyc, setShowKyc] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Status foto tidak boleh menggagalkan Dompet: cukup tidak menampilkan pengingat.
  const loadKyc = useCallback(() => { getAgentKycStatus().then(setKyc).catch(() => {}); }, []);
  useEffect(() => { loadKyc(); }, [loadKyc]);

  const openList = (next: WalletTab, nextFilter?: CommissionFilter) => {
    setTab(next);
    if (nextFilter) setFilter(nextFilter);
    requestAnimationFrame(() => listRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }));
  };

  if (!data) {
    if (phase === 'failed') {
      return (
        <div className="px-4 pb-28 pt-4">
          <AgLoadError title={t('Your wallet could not be loaded', 'Dompet belum bisa dimuat')}
            body={t('Your money is safe. Check your connection, then try again.', 'Dana Anda aman. Periksa koneksi internet, lalu coba lagi.')}
            retryLabel={t('Try again', 'Coba lagi')} onRetry={() => void reload()} />
        </div>
      );
    }
    return <AgWalletSkeleton label={t('Loading your wallet…', 'Memuat dompet…')} layers={[t('Waiting for clients to pay', 'Menunggu klien membayar'), t('On its way to your bank', 'Sedang dicairkan'), t('Total earned', 'Total komisi masuk')]} />;
  }

  const stale = phase === 'failed';
  const balance = data.wallet?.balance ?? 0;
  const canWithdraw = balance >= MIN_WITHDRAWAL;
  const pending = (data.commissions ?? []).filter(c => c.status === 'PENDING');
  const pendingTotal = pending.reduce((sum, c) => sum + (Number(c.commission_amount) || 0), 0);
  const open = data.withdrawals.filter(isWithdrawalOpen);
  const openTotal = open.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  const money = (value: number) => (hidden ? '••••' : <AgAmount value={value} size="md" showDecimals={false} />);
  const sell = () => { setSheet(null); onNavigate('quotes'); };
  const withdraw = () => onNavigate('wallet');
  const account = accounts[0];

  const tabs: Array<AgTabOption<WalletTab>> = [
    { id: 'ledger', label: t('History', 'Riwayat') },
    { id: 'commissions', label: t('Commission', 'Komisi'), count: pending.length || undefined },
    { id: 'withdrawals', label: t('Withdrawals', 'Penarikan'), count: open.length || undefined },
  ];

  return (
    <div className="min-h-screen pb-28">
      {/* Yang siap ditarik dan tombolnya di langit, lalu satu lapisan bukit
          untuk tiap angka lain. Emas hanya untuk uang yang masih menunggu. */}
      <BukitHero
        part={dayPart}
        edge={1}
        className="agb-hero--wallet"
        label={t('Wallet balance', 'Saldo dompet')}
        scene={(
          <AgHeroStrata
            label={t('Wallet details', 'Rincian dompet')}
            items={[
              {
                id: 'pending', label: t('Waiting for clients to pay', 'Menunggu klien membayar'),
                hint: data.commissions === null ? t('Could not be loaded', 'Belum bisa dimuat') : t(`${pending.length} commissions`, `${pending.length} komisi`),
                waiting: pendingTotal > 0, value: data.commissions === null ? '—' : money(pendingTotal),
                onOpen: () => openList('commissions', 'pending'), openLabel: t('See waiting commissions', 'Lihat komisi yang menunggu'),
              },
              {
                id: 'open', label: t('On its way to your bank', 'Sedang dicairkan'), hint: t(`${open.length} withdrawals`, `${open.length} penarikan`),
                waiting: openTotal > 0, value: money(openTotal),
                onOpen: () => openList('withdrawals'), openLabel: t('See withdrawals', 'Lihat penarikan'),
              },
              { id: 'earned', label: t('Total earned', 'Total komisi masuk'), hint: t('Since you joined', 'Sejak akun dibuat'), value: money(data.wallet?.total_earned ?? 0) },
            ]}
          />
        )}
      >
        <div className="flex items-center gap-1">
          <p className="agb-eyebrow">{t('Ready to withdraw', 'Siap ditarik')}{stale && at ? t(`, as of ${clockLabel(at, true)}`, `, per ${clockLabel(at)}`) : ''}</p>
          <button
            type="button"
            onClick={toggleHidden}
            aria-label={hidden ? t('Show balance', 'Tampilkan saldo') : t('Hide balance', 'Sembunyikan saldo')}
            aria-pressed={hidden}
            className="agb-eye ag-press"
          >
            {hidden ? <Eye size={17} /> : <EyeOff size={17} />}
          </button>
        </div>
        <h2 className="agb-amount" data-size={heroAmountSize(balance)}>
          {hidden ? <span>Rp •••••••</span> : <AgAmount value={balance} size="xl" showDecimals={balance % 1 !== 0} />}
        </h2>
        <div>
          <button type="button" onClick={withdraw} disabled={!canWithdraw || stale} className="agb-cta ag-press ag-ripple">
            <ArrowUpRight size={19} strokeWidth={2.4} />
            {t('Withdraw funds', 'Tarik dana')}
          </button>
        </div>
        {!canWithdraw && <p className="agb-note mt-2">{t('Minimum withdrawal Rp\u00A010,000', 'Minimal penarikan Rp\u00A010.000')}</p>}
      </BukitHero>

      <div className="agb-wallet">
        {stale && (
          <div role="alert" className="agb-source">
            <span className="agb-source__icon" aria-hidden="true"><AgIcon name="offline" size={19} managedId={false} /></span>
            <span className="min-w-0 flex-1">
              <span className="agb-source__title">{t('No connection', 'Sinyal terputus')}</span>
              <span className="agb-source__hint">{t('These are the last numbers. Withdrawals reopen once you are back online.', 'Ini angka terakhir. Tarik dana dibuka lagi begitu tersambung.')}</span>
            </span>
            <button type="button" onClick={() => void reload()} className="agb-today__go ag-press">{t('Retry', 'Coba lagi')}</button>
          </div>
        )}

        {hint === 'sent' && (
          <div role="status" className="agb-source" data-done="true">
            <span className="agb-source__icon" aria-hidden="true"><AgIcon name="check" size={18} strokeWidth={2.4} managedId={false} /></span>
            <span className="min-w-0 flex-1">
              <span className="agb-source__title">{t('Withdrawal requested', 'Penarikan diajukan')}</span>
              <span className="agb-source__hint">{t('Finance is checking it. Follow it below.', 'Tim Keuangan sedang memeriksanya. Perkembangannya ada di bawah.')}</span>
            </span>
          </div>
        )}

        {notices}

        {/* v2.44.0: pengingat foto verifikasi, setelah transaksi pertama atau
            saat sudah ada saldo, karena di situlah foto dibutuhkan. */}
        {kyc && !kyc.complete && (kyc.first_transaction_done || balance > 0) && (
          <button type="button" onClick={() => setShowKyc(true)} className="agb-source ag-press w-full text-left">
            <span className="agb-today__icon" data-tone="spark" aria-hidden="true"><AgIcon name="camera" size={20} managedId={false} /></span>
            <span className="min-w-0 flex-1">
              <span className="agb-source__title">{t('Add your verification photos', 'Lengkapi foto verifikasi')}</span>
              <span className="agb-source__hint">{t(`${kyc.missing.length} of 3 photos missing. Withdrawals need all three.`, `${kyc.missing.length} dari 3 foto belum ada. Dana bisa dicairkan setelah lengkap.`)}</span>
            </span>
            <AgIcon name="chevron" size={16} className="shrink-0 opacity-50" />
          </button>
        )}

        {/* Rekening, koin, simulator: tiga ubin kecil, isinya di lembar. */}
        <div className="agb-trio">
          <button type="button" className="ag-press" onClick={() => setSheet('accounts')} aria-label={t('Manage payout account', 'Kelola rekening pencairan')}>
            <AgIcon name="bank" size={20} managedId={false} />
            <span className="agb-trio__label">{t('Account', 'Rekening')}</span>
            <span className="agb-trio__value ag-num">{account ? `${bankName(account.bank_code)} ${maskAccountNumber(account.account_number).replace('•••• ', '••')}` : t('Add', 'Tambahkan')}</span>
          </button>
          <button type="button" className="ag-press" onClick={() => setSheet('coins')} aria-label={t('SurePath coins', 'Koin SurePath')}>
            <AgIcon name="coin" size={20} managedId={false} />
            <span className="agb-trio__label">{t('Coins', 'Koin')}</span>
            <span className="agb-trio__value ag-num">{hidden ? '•••' : data.coins.toLocaleString('id-ID')}</span>
          </button>
          <button type="button" className="ag-press" onClick={() => setSheet('simulator')} aria-label={t('Commission simulator', 'Simulator komisi')}>
            <AgIcon name="trend" size={20} managedId={false} />
            <span className="agb-trio__label">{t('Simulator', 'Simulator')}</span>
            <span className="agb-trio__value">{t('Estimate', 'Hitung')}</span>
          </button>
        </div>

        <div ref={listRef} className="agb-wallet__list">
          <AgSegmentedTabs options={tabs} value={tab} onChange={setTab} variant="bar" layoutId="ag-wallet-tabs" />
          <div key={tab} className="ag-wallet-panel">
            {tab === 'ledger' && <LedgerPanel txns={data.txns} hidden={hidden} en={en} t={t} onSell={sell} />}
            {tab === 'commissions' && <CommissionPanel rows={data.commissions} filter={filter} onFilter={setFilter} hidden={hidden} en={en} t={t} onSell={sell} onRetry={() => void reload()} busy={phase === 'loading'} />}
            {tab === 'withdrawals' && <WithdrawalPanel rows={data.withdrawals} txns={data.txns} withdrawn={Math.max(0, (data.wallet?.total_withdrawn ?? 0) - openTotal)} hidden={hidden} en={en} t={t} canWithdraw={canWithdraw && !stale} onWithdraw={withdraw} onSell={sell} />}
          </div>
        </div>
      </div>

      <AccountsSheet open={sheet === 'accounts'} onClose={() => setSheet(null)} t={t} accounts={accounts} profileName={sessionName()} onSave={save} onDelete={remove} />
      <CoinSheet open={sheet === 'coins'} onClose={() => setSheet(null)} t={t} agentId={agentId} coins={data.coins} en={en} onSell={sell} />
      <SimulatorSheet open={sheet === 'simulator'} onClose={() => setSheet(null)} t={t} rows={data.commissions ?? []} onSell={sell} />
      <AgentKycSheet open={showKyc} reason="reminder" onClose={() => { setShowKyc(false); loadKyc(); }} />
    </div>
  );
};

export default AgentWalletView;
