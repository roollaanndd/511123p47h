// Kalender Armada — kapan perlindungan tiap unit berakhir, dari yang paling
// dekat. Menggabungkan unit di order armada (radar 90 hari dari server) dan
// polis satuan milik akun ini. Unit order armada membuka berkas order-nya.
// CSV dinetralkan dari formula lewat sanitizeCsvCell() (CWE-1236).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import {
  b2bFriendlyError, getCustomerOrders, getMyB2BFleetRenewals, type B2BFleetRenewalItem,
} from '../../services/supabaseService';
import { buildRenewalQueue, type RenewalCandidate } from '../../services/renewalEngine';
import { sanitizeCsvCell } from '../../services/b2bSecurity';
import {
  AngkaRingkas, Baris, GagalSegar, Grup, Halaman, Kerangka, Kosong, KotakCari, SaringKeping, type BarisIsi,
} from '../shared/meja/Halaman';
import { Tombol } from '../shared/meja/Meja';
import { tanggal } from '../shared/meja/format';

/** Deterministic, formula-safe CSV (finance-calendar paste). */
export function fleetCsv(queue: RenewalCandidate[]): string {
  const head = 'policy_number,product,end_date,tier,days_left';
  const rows = queue.map(q => [
    sanitizeCsvCell(q.policyNumber),
    sanitizeCsvCell(q.productName, true),
    sanitizeCsvCell(q.endDate.slice(0, 10)),
    sanitizeCsvCell(q.tier),
    sanitizeCsvCell(String(q.daysLeft)),
  ].join(','));
  return [head, ...rows].join('\n');
}

/** Formula-safe CSV export for the 90-day batch renewal radar. */
export function batchRenewalsCsv(items: B2BFleetRenewalItem[]): string {
  const head = 'batch_number,nasabah_name,plate_no,vehicle,coverage_end_date,urgency,days_remaining';
  const rows = items.map(r => [
    sanitizeCsvCell(r.batch_number ?? ''),
    sanitizeCsvCell(r.nasabah_name, true),
    sanitizeCsvCell(r.plate_no ?? ''),
    sanitizeCsvCell([r.make, r.model].filter(Boolean).join(' '), true),
    sanitizeCsvCell(r.coverage_end_date.slice(0, 10)),
    sanitizeCsvCell(r.urgency),
    sanitizeCsvCell(String(r.days_remaining)),
  ].join(','));
  return [head, ...rows].join('\n');
}

const RENEWAL_TONE: Record<B2BFleetRenewalItem['urgency'], BarisIsi['nada']> = { CRITICAL: 'merah', SOON: 'emas', PLANNED: undefined };

interface Props {
  lang: Language;
  /** id akun klien B2B (sp_users.id). Hanya polis yang dipegang akun ini yang dihitung. */
  clientId?: string;
  /** Unit di order armada yang polisnya sudah terbit; angkanya sama dengan di Beranda. */
  unitArmada?: number;
  onBerkas?: (id: string) => void;
}

interface Jadwal { id: string; judul: string; ket: string; akhir: string; sisa: number; nada: BarisIsi['nada']; batch: string | null; cari: string; mobil: boolean }
type Saring = 'semua' | 'dekat' | 'berakhir';

const unduhCsv = (isi: string, nama: string) => {
  const url = URL.createObjectURL(new Blob([isi], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = nama; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

const B2BFleetCalendar: React.FC<Props> = ({ lang, clientId, unitArmada = 0, onBerkas }) => {
  const en = lang === Language.EN;
  const t = useCallback((id: string, eng: string) => (en ? eng : id), [en]);
  const [orders, setOrders] = useState<Awaited<ReturnType<typeof getCustomerOrders>>>([]);
  const [renewals, setRenewals] = useState<B2BFleetRenewalItem[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState('');
  const [versi, setVersi] = useState(0);
  const [kata, setKata] = useState('');
  const [saring, setSaring] = useState<Saring>('semua');
  const ulang = () => setVersi((v) => v + 1);

  useEffect(() => {
    let hidup = true;
    setMemuat(true); setGagal('');
    // get_my_orders mengembalikan order di mana akun ini agen ATAU pemegang
    // polis. Kalender hanya menghitung polis yang dipegang akun klien ini
    // (client_id = akun ini), definisi yang sama dengan b2b_my_payments.
    void Promise.allSettled([getCustomerOrders(clientId ?? '', true), getMyB2BFleetRenewals(90)]).then(([polis, unit]) => {
      if (!hidup) return;
      if (polis.status === 'fulfilled') setOrders(clientId ? polis.value.filter((x) => x.client_id === clientId) : []);
      if (unit.status === 'fulfilled') setRenewals(unit.value);
      const galat = [polis, unit].find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (galat) setGagal(b2bFriendlyError(galat.reason, en));
      setMemuat(false);
    });
    return () => { hidup = false; };
  }, [clientId, versi, en]);

  const antrean = useMemo(() => buildRenewalQueue(orders), [orders]);
  const jadwal = useMemo<Jadwal[]>(() => [
    ...renewals.map((r) => {
      const mobil = [r.make, r.model].filter(Boolean).join(' ');
      return {
        id: `unit-${r.id}`, judul: r.plate_no || mobil || r.nasabah_name, ket: [r.plate_no ? mobil : '', r.nasabah_name, r.batch_number].filter(Boolean).join(' · '),
        akhir: r.coverage_end_date, sisa: r.days_remaining, nada: r.days_remaining < 0 ? 'merah' as const : RENEWAL_TONE[r.urgency], batch: r.batch_id, mobil: true,
        cari: `${r.plate_no ?? ''} ${(r.plate_no ?? '').replace(/\s+/g, '')} ${mobil} ${r.nasabah_name} ${r.batch_number ?? ''}`.toLowerCase(),
      };
    }),
    ...antrean.map((q) => ({
      id: `polis-${q.orderId}`, judul: q.productName || q.policyNumber, ket: [q.policyNumber, q.orderNumber].filter(Boolean).join(' · '), akhir: q.endDate, sisa: q.daysLeft,
      nada: q.tier === 'EXPIRED' ? 'merah' as const : q.tier === 'CRITICAL' ? 'merah' as const : q.tier === 'SOON' ? 'emas' as const : undefined, batch: null, mobil: false,
      cari: `${q.policyNumber} ${q.orderNumber} ${q.productName}`.toLowerCase(),
    })),
  ].sort((a, b) => a.akhir.localeCompare(b.akhir)), [renewals, antrean]);

  const dekat = jadwal.filter((j) => j.sisa >= 0 && j.sisa <= 30);
  const berakhir = jadwal.filter((j) => j.sisa < 0);
  const terlihat = useMemo(() => {
    const q = kata.trim().toLowerCase();
    return jadwal.filter((j) => (saring === 'semua' || (saring === 'dekat' ? j.sisa >= 0 && j.sisa <= 30 : j.sisa < 0)) && (!q || j.cari.includes(q)));
  }, [jadwal, kata, saring]);
  const bulan = useMemo(() => {
    const peta = new Map<string, Jadwal[]>();
    for (const j of terlihat) {
      const k = j.sisa < 0 ? t('Sudah berakhir', 'Already ended') : new Date(j.akhir).toLocaleDateString(en ? 'en-GB' : 'id-ID', { month: 'long', year: 'numeric' });
      peta.set(k, [...(peta.get(k) ?? []), j]);
    }
    return [...peta];
  }, [terlihat, en, t]);
  const sisaTeks = (n: number) => (n < 0 ? t(`Berakhir ${Math.abs(n)} hari lalu`, `Ended ${Math.abs(n)} days ago`)
    : n === 0 ? t('Berakhir hari ini', 'Ends today') : t(`${n} hari lagi`, `${n} days left`));
  const pilih = (s: Saring) => setSaring((v) => (v === s ? 'semua' : s));
  const hariIni = new Date().toISOString().slice(0, 10);
  const terlindungi = unitArmada + antrean.filter((q) => q.tier !== 'EXPIRED').length;
  const siap = jadwal.length > 0 || terlindungi > 0;

  return (
    <Halaman
      judul={t('Kalender Armada', 'Fleet Calendar')} idJudul="b2b-fleet-title"
      ket={siap ? (dekat.length ? t(`${dekat.length} perlindungan berakhir dalam 30 hari`, `${dekat.length} covers end within 30 days`) : t('Tidak ada yang berakhir dalam 30 hari', 'Nothing ends within 30 days')) : undefined}
      alat={<button type="button" className="mj-bulat" onClick={ulang} disabled={memuat} aria-label={t('Perbarui', 'Refresh')}><RefreshCw size={18} className={memuat ? 'mj-putar' : ''} aria-hidden /></button>}
    >
      {memuat && !jadwal.length ? <Kerangka angka label={t('Memuat kalender armada', 'Loading fleet calendar')} />
        : gagal && !jadwal.length ? (
          <Grup><Kosong gagal ikon="calendar" judul={t('Kalender belum bisa dimuat', 'The calendar could not load')} isi={gagal} tombol={{ label: t('Coba lagi', 'Try again'), onPilih: ulang, utama: true, sibuk: memuat }} /></Grup>
        ) : !siap ? (
          <Grup><Kosong ikon="calendar" judul={t('Belum ada unit yang terlindungi', 'No covered units yet')} isi={t('Setelah polis terbit, tanggal berakhir tiap unit muncul di sini.', 'Once policies are issued, each unit\'s end date appears here.')} /></Grup>
        ) : (
          <>
            {gagal && <GagalSegar isi={t('Sebagian jadwal belum bisa dimuat.', 'Part of the schedule could not load.')} label={t('Coba lagi', 'Try again')} onUlang={ulang} />}
            <AngkaRingkas label={t('Ringkasan armada', 'Fleet summary')} angka={[
              { id: 'lindung', label: t('Unit terlindungi', 'Covered units'), nilai: terlindungi.toLocaleString(en ? 'en-GB' : 'id-ID') },
              { id: 'dekat', label: t('Berakhir dalam 30 hari', 'Ending within 30 days'), nilai: String(dekat.length), nada: dekat.length ? 'emas' : undefined, aktif: saring === 'dekat', onPilih: () => pilih('dekat') },
              { id: 'akhir', label: t('Sudah berakhir', 'Already ended'), nilai: String(berakhir.length), nada: berakhir.length ? 'merah' : undefined, aktif: saring === 'berakhir', onPilih: () => pilih('berakhir') },
            ]} />
            {jadwal.length > 0 && (
              <div className="mj-hal__saring">
                <KotakCari nilai={kata} onUbah={setKata} petunjuk={t('Cari pelat, mobil, atau nomor polis', 'Search plate, vehicle, or policy')} labelHapus={t('Hapus kata pencarian', 'Clear search')} />
                <SaringKeping<Saring>
                  label={t('Saring jadwal', 'Filter schedule')} nilai={saring} semua="semua" onPilih={setSaring}
                  pilihan={[{ id: 'semua', label: t('Semua', 'All') }, { id: 'dekat', label: t('30 hari ke depan', 'Next 30 days'), hitung: dekat.length }, { id: 'berakhir', label: t('Sudah berakhir', 'Already ended'), hitung: berakhir.length }]}
                />
              </div>
            )}
            {bulan.map(([nama, isi]) => (
              <Grup key={nama} judul={nama} hitung={isi.length}>
                {isi.map((j) => {
                  const batch = j.batch;
                  return <Baris key={j.id} ikon={j.mobil ? 'car' : 'policy'} judul={j.judul} ket={j.ket} kanan={tanggal(j.akhir, en)} status={sisaTeks(j.sisa)} nada={j.nada} onBuka={batch && onBerkas ? () => onBerkas(`batch-${batch}`) : undefined} />;
                })}
              </Grup>
            ))}
            {!terlihat.length && (
              <Grup>
                {jadwal.length
                  ? <Kosong ikon="calendar" judul={t('Tidak ada unit di saringan ini', 'No units in this filter')} tombol={{ label: t('Tampilkan semua', 'Show all'), onPilih: () => { setSaring('semua'); setKata(''); } }} />
                  : <Kosong ikon="check" judul={t('Tidak ada yang berakhir dalam 90 hari', 'Nothing ends within 90 days')} isi={t('Unit order armada muncul di sini 90 hari sebelum perlindungannya berakhir.', 'Fleet units appear here 90 days before their cover ends.')} />}
              </Grup>
            )}
            {(renewals.length > 0 || antrean.length > 0) && (
              <div className="mj-unduh">
                {renewals.length > 0 && <Tombol kecil onClick={() => unduhCsv(batchRenewalsCsv(renewals), `SurePath-Batch-Renewals-${hariIni}.csv`)}><Download size={16} aria-hidden />{t('Unduh jadwal unit (CSV)', 'Download unit schedule (CSV)')}</Tombol>}
                {antrean.length > 0 && <Tombol kecil onClick={() => unduhCsv(fleetCsv(antrean), `SurePath-Fleet-Renewal-${hariIni}.csv`)}><Download size={16} aria-hidden />{t('Unduh jadwal polis (CSV)', 'Download policy schedule (CSV)')}</Tombol>}
              </div>
            )}
          </>
        )}
    </Halaman>
  );
};

export default B2BFleetCalendar;
