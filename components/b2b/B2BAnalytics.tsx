// Analitik — belanja premi klien B2B. Memilih satu bulan di grafik menampilkan
// order bulan itu, dan tiap order membuka berkasnya. CSV dinetralkan dari
// formula lewat sanitizeCsvCell() (CWE-1236).
import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Language } from '../../types';
import type { SpB2BSubmission, SpB2BQuote } from '../../services/supabaseService';
import type { SpB2BBatch } from '../../services/b2bBulk';
import { berkasBatch, namaProdukB2B, penawaranBisaDiterima } from '../../services/berkas';
import { sanitizeCsvCell } from '../../services/b2bSecurity';
import { AngkaRingkas, Baris, Grup, Halaman, Kerangka, Kosong } from '../shared/meja/Halaman';
import { Tombol } from '../shared/meja/Meja';
import { rupiah, rupiahRingkas, tanggal } from '../shared/meja/format';

interface Props {
  submissions: SpB2BSubmission[];
  quotes: SpB2BQuote[];
  bulkBatches: SpB2BBatch[];
  lang: Language;
  loading?: boolean;
  onBerkas?: (id: string) => void;
}

interface Bulan { kunci: string; pendek: string; panjang: string; nilai: number; batch: SpB2BBatch[] }

const kunciBulan = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
// Tanggal lunas tidak disimpan di batch; acuannya tanggal terbit, lalu
// pembaruan terakhir, lalu tanggal dibuat.
const tanggalLunas = (b: SpB2BBatch) => b.issued_at ?? b.updated_at ?? b.created_at;

/** Batang mendatar untuk membandingkan beberapa nama. */
const BatangNama: React.FC<{ isi: Array<{ id: string; nama: string; nilai: number; teks: string }> }> = ({ isi }) => {
  const puncak = Math.max(1, ...isi.map((x) => x.nilai));
  return (
    <ul className="mj-bnama">
      {isi.map((x) => (
        <li key={x.id}><span><b>{x.nama}</b><strong>{x.teks}</strong></span><i aria-hidden="true"><i style={{ width: `${Math.max(3, (x.nilai / puncak) * 100)}%` }} /></i></li>
      ))}
    </ul>
  );
};

const B2BAnalytics: React.FC<Props> = ({ submissions, quotes, bulkBatches, lang, loading = false, onBerkas }) => {
  const en = lang === Language.EN;
  const t = (id: string, eng: string) => (en ? eng : id);
  const [dipilih, setDipilih] = useState<string | null>(null);

  const s = useMemo(() => {
    const lunas = bulkBatches.filter((b) => b.status === 'PAID' || b.status === 'ISSUED');
    const belum = bulkBatches.filter((b) => b.status === 'SUBMITTED' || b.status === 'INVOICED');
    const jumlah = (list: SpB2BBatch[]) => list.reduce((n, b) => n + (b.total_amount ?? 0), 0);
    const kini = new Date();
    const lokal = en ? 'en-GB' : 'id-ID';
    const bulan: Bulan[] = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(kini.getFullYear(), kini.getMonth() - 11 + i, 1);
      return { kunci: kunciBulan(d), pendek: d.toLocaleDateString(lokal, { month: 'short' }), panjang: d.toLocaleDateString(lokal, { month: 'long', year: 'numeric' }), nilai: 0, batch: [] };
    });
    const peta = new Map(bulan.map((b) => [b.kunci, b]));
    for (const b of lunas) {
      const iso = tanggalLunas(b);
      const wadah = iso ? peta.get(kunciBulan(new Date(iso))) : undefined;
      if (wadah) { wadah.nilai += b.total_amount ?? 0; wadah.batch.push(b); }
    }
    const tahunIni = lunas.filter((b) => { const iso = tanggalLunas(b); return !!iso && new Date(iso).getFullYear() === kini.getFullYear(); });
    const asuransi = new Map<string, number>();
    for (const b of lunas) { const nama = b.insurer_name?.trim() || t('Belum ditugaskan', 'Not assigned yet'); asuransi.set(nama, (asuransi.get(nama) ?? 0) + (b.total_amount ?? 0)); }
    const produk = new Map<string, number>();
    for (const x of submissions) produk.set(x.product_type ?? '', (produk.get(x.product_type ?? '') ?? 0) + 1);
    const urut = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { lunas, belum, tahunIni, bulan, nilaiTahunIni: jumlah(tahunIni), nilaiBelum: jumlah(belum), rata: lunas.length ? jumlah(lunas) / lunas.length : 0, asuransi: urut(asuransi), produk: urut(produk) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submissions, bulkBatches, en]);

  const unduh = () => {
    const isi = ['month,paid_premium_idr', ...s.bulan.map((m) => `${sanitizeCsvCell(m.panjang, true)},${sanitizeCsvCell(m.nilai)}`)].join('\n');
    const url = URL.createObjectURL(new Blob([isi], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `SurePath-B2B-Analytics-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const kiniBulan = s.bulan[11];
  const laluBulan = s.bulan[10];
  const selisih = laluBulan.nilai > 0 ? Math.round(((kiniBulan.nilai - laluBulan.nilai) / laluBulan.nilai) * 100) : null;
  const ketBulan = selisih === null ? t('Bulan lalu belum ada premi', 'No premium last month')
    : selisih === 0 ? t('Sama dengan bulan lalu', 'Same as last month')
      : selisih > 0 ? t(`Naik ${selisih}% dari bulan lalu`, `Up ${selisih}% from last month`) : t(`Turun ${Math.abs(selisih)}% dari bulan lalu`, `Down ${Math.abs(selisih)}% from last month`);
  // Bulan terakhir yang ada isinya langsung terpilih, jadi grafik selalu punya angka yang terbaca.
  const aktif = s.bulan.find((m) => m.kunci === dipilih) ?? [...s.bulan].reverse().find((m) => m.nilai > 0) ?? kiniBulan;
  const puncak = Math.max(1, ...s.bulan.map((m) => m.nilai));
  const orderan = (n: number) => t(`${n} order`, n === 1 ? '1 order' : `${n} orders`);
  const kosong = !bulkBatches.length && !submissions.length;
  const tawaran = quotes.filter((q) => penawaranBisaDiterima(q)).length;

  return (
    <Halaman
      judul={t('Analitik', 'Analytics')} idJudul="b2b-analytics-title"
      ket={loading || kosong ? undefined : t('Premi yang sudah dibayar, per bulan dan per asuransi', 'Paid premium by month and by insurer')}
      alat={s.lunas.length > 0 && <Tombol kecil onClick={unduh}><Download size={16} aria-hidden />{t('Unduh CSV', 'Download CSV')}</Tombol>}
    >
      {loading ? <Kerangka angka baris={3} label={t('Memuat analitik', 'Loading analytics')} />
        : kosong ? (
          <Grup><Kosong ikon="trend" judul={t('Belum ada yang bisa dihitung', 'Nothing to chart yet')} isi={t('Grafik terisi setelah order pertama Anda dibayar.', 'The chart fills in once your first order is paid.')} /></Grup>
        ) : (
          <>
            <AngkaRingkas label={t('Ringkasan premi', 'Premium summary')} angka={[
              { id: 'tahun', label: t('Premi lunas tahun ini', 'Premium paid this year'), nilai: rupiahRingkas(s.nilaiTahunIni, en), ket: orderan(s.tahunIni.length) },
              { id: 'bulan', label: t('Bulan ini', 'This month'), nilai: rupiahRingkas(kiniBulan.nilai, en), ket: ketBulan },
              { id: 'belum', label: t('Premi belum lunas', 'Premium not yet paid'), nilai: rupiahRingkas(s.nilaiBelum, en), ket: orderan(s.belum.length), nada: s.belum.length ? 'emas' : undefined },
              { id: 'rata', label: t('Rata-rata per order', 'Average per order'), nilai: rupiahRingkas(s.rata, en), ket: t('dari order yang lunas', 'across paid orders') },
            ]} />
            <section className="mj-lbr" aria-labelledby="b2b-tren">
              <header>
                <div><h2 id="b2b-tren">{t('Premi 12 bulan terakhir', 'Premium, last 12 months')}</h2><p>{t('Pilih satu bulan untuk melihat order-nya.', 'Choose a month to see its orders.')}</p></div>
              </header>
              <p className="mj-batang__baca" aria-live="polite"><b>{rupiah(aktif.nilai)}</b><span>{aktif.panjang}, {orderan(aktif.batch.length)}</span></p>
              <div className="mj-batang" role="group" aria-label={t('Premi per bulan', 'Premium by month')}>
                {s.bulan.map((m) => (
                  <button key={m.kunci} type="button" aria-pressed={m.kunci === aktif.kunci} aria-label={`${m.panjang}: ${rupiah(m.nilai)}`} onClick={() => setDipilih(m.kunci)}>
                    <i aria-hidden="true"><i data-nol={!m.nilai || undefined} style={{ height: m.nilai ? `${Math.max(4, (m.nilai / puncak) * 100)}%` : undefined }} /></i>
                    <span aria-hidden="true">{m.pendek}</span>
                  </button>
                ))}
              </div>
            </section>
            {aktif.batch.length > 0 && (
              <Grup judul={t(`Order ${aktif.panjang}`, `Orders in ${aktif.panjang}`)} hitung={aktif.batch.length}>
                {[...aktif.batch].sort((a, b) => (b.total_amount ?? 0) - (a.total_amount ?? 0)).map((b) => {
                  const x = berkasBatch(b, 'b2b', en ? 'EN' : 'ID');
                  return <Baris key={b.id} ikon={x.ikon} judul={x.judul} ket={[b.batch_number, b.insurer_name, tanggal(tanggalLunas(b), en)].filter(Boolean).join(' · ')} kanan={rupiah(b.total_amount)} status={b.status === 'ISSUED' ? t('Polis terbit', 'Policy issued') : t('Lunas', 'Paid')} nada="ok" onBuka={onBerkas ? () => onBerkas(x.id) : undefined} />;
                })}
              </Grup>
            )}
            <div className="mj-kolom" data-kolom="rata">
              <section className="mj-lbr" aria-labelledby="b2b-asuransi">
                <header><div><h2 id="b2b-asuransi">{t('Premi per asuransi', 'Premium by insurer')}</h2><p>{t('Sepanjang waktu, dari order yang lunas', 'All time, from paid orders')}</p></div></header>
                {s.asuransi.length ? <BatangNama isi={s.asuransi.map(([nama, n]) => ({ id: nama, nama, nilai: n, teks: rupiahRingkas(n, en) }))} />
                  : <p className="mj-sepi">{t('Belum ada order yang lunas.', 'No paid orders yet.')}</p>}
              </section>
              <section className="mj-lbr" aria-labelledby="b2b-jenis">
                <header><div><h2 id="b2b-jenis">{t('Pengajuan per jenis', 'Requests by type')}</h2><p>{tawaran ? t(`${tawaran} penawaran menunggu keputusan Anda`, `${tawaran} ${tawaran === 1 ? 'quote waits' : 'quotes wait'} for your decision`) : t('Semua pengajuan perusahaan Anda', 'All requests from your company')}</p></div></header>
                {s.produk.length ? <BatangNama isi={s.produk.map(([kode, n]) => ({ id: kode || '-', nama: namaProdukB2B(kode, en ? 'EN' : 'ID'), nilai: n, teks: String(n) }))} />
                  : <p className="mj-sepi">{t('Belum ada pengajuan.', 'No requests yet.')}</p>}
              </section>
            </div>
          </>
        )}
    </Halaman>
  );
};

export default B2BAnalytics;
