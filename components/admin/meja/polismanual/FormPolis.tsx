// Isian polis manual (v2.105.0). Berkas polisnya diunggah lebih dulu, Pathy
// mengusulkan isinya, dan orang yang memeriksa. Komisi dan koin tidak pernah
// diketik: angkanya datang dari server dan berubah mengikuti isian.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Search, Sparkles } from 'lucide-react';
import { getAllAgents, type SpUser } from '../../../../services/supabaseService';
import { mintaAsuransi, type AsuransiPilihan } from './sumber';
import {
  OfflineError, checkOfflineFile, quoteOfflinePolicy, readOfflineImage, saveOfflinePolicy, submitOfflinePolicy, uploadOfflineDocument,
  type OfflineCase, type OfflineQuote, type OfflineReading,
} from '../../../../services/offlinePolicies';
import { PRODUCT_LINES, type ProductLine } from '../../../../supabase/functions/_shared/offlinePolicy';
import { Galat, Tombol } from '../../../shared/meja/Meja';
import { rupiah } from '../../../shared/meja/format';
import { DaftarBerkas, Jatuhkan, Kolom, Persen, Uang, dariPersen, hariIni, kalimat, kePersen, koin, persen } from './bagian';

const UANG = ['base_premium', 'addon_premium', 'policy_cost', 'stamp_duty', 'other_fees', 'discount_amount'] as const;
const TEKS = ['client_name', 'client_phone', 'client_email', 'product_name', 'policy_number', 'object_name', 'object_address', 'start_date', 'end_date', 'issued_date'] as const;
type Isian = Record<(typeof UANG)[number] | (typeof TEKS)[number] | 'agent_id' | 'insurer_id' | 'sum_insured' | 'tarif' | 'alasan' | 'tarifAsuransi', string> & { product_line: ProductLine; payee: '' | 'SUREPATH' | 'INSURER'; pakaiSendiri: boolean; tahan: boolean };
const teks = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const isiAwal = (c?: OfflineCase | null): Isian => ({
  ...(Object.fromEntries([...UANG, ...TEKS, 'sum_insured', 'agent_id', 'insurer_id'].map((k) => [k, c ? teks((c as unknown as Record<string, unknown>)[k]) : ''])) as unknown as Isian),
  ...(c ? Object.fromEntries(UANG.map((k) => [k, Number(c[k]) ? String(c[k]) : ''])) : {}),
  product_line: c?.product_line ?? 'PROPERTY', payee: c?.payee ?? '', pakaiSendiri: c?.commission_rate_source === 'EXCEPTION',
  tarif: c?.commission_rate_source === 'EXCEPTION' ? kePersen(c.commission_rate) : '', alasan: c?.commission_rate_reason ?? '',
  tarifAsuransi: kePersen(c?.insurer_commission_rate), tahan: c?.hold_until_insurer_pays ?? false,
});
const keKirim = (f: Isian): Record<string, unknown> => ({
  ...Object.fromEntries([...TEKS, 'agent_id', 'insurer_id', 'product_line', 'payee'].map((k) => [k, (f as unknown as Record<string, string>)[k] || null])),
  ...Object.fromEntries([...UANG, 'sum_insured' as const].map((k) => [k, f[k] ? Number(f[k]) : null])),
  commission_rate: dariPersen(f.tarif), commission_rate_reason: f.alasan || null, use_exception: f.pakaiSendiri, insurer_commission_rate: dariPersen(f.tarifAsuransi), hold_until_insurer_pays: f.tahan,
});

/** Mitra dicari dengan nama atau kodenya; akun nonaktif tidak ditawarkan. */
const PilihMitra: React.FC<{ mitra: SpUser[] | null; nilai: string; galat?: string; onPilih: (id: string) => void }> = ({ mitra, nilai, galat, onPilih }) => {
  const [kata, setKata] = useState('');
  const terpilih = mitra?.find((m) => m.id === nilai);
  const cocok = useMemo(() => { const q = kata.trim().toLowerCase(); return (mitra ?? []).filter((m) => !q || `${m.name} ${m.agent_code ?? ''} ${m.email}`.toLowerCase().includes(q)).slice(0, 6); }, [mitra, kata]);
  if (terpilih) {
    return (
      <div className="mj-isian" data-lebar><span className="mj-isian__k">Mitra yang menutup</span>
        <div className="mj-terpilih"><i className="mj-av" data-pihak="mitra">{terpilih.name.charAt(0).toUpperCase()}</i><span><b>{terpilih.name}</b><small>{[terpilih.agent_code, terpilih.tier].filter(Boolean).join(', ') || terpilih.email}</small></span><Tombol kecil jenis="polos" onClick={() => onPilih('')}>Ganti</Tombol></div>
      </div>
    );
  }
  return (
    <Kolom label="Mitra yang menutup" nama="agent_id" wajib lebar galat={galat} ket={mitra ? undefined : 'Memuat daftar mitra.'}>
      {(p) => (
        <>
          <div className="mj-cari-k" style={{ margin: 0 }}><Search size={17} aria-hidden /><input {...p} type="search" value={kata} onChange={(e) => setKata(e.target.value)} placeholder="Cari nama atau kode mitra" autoComplete="off" /></div>
          {(kata || galat) && <div className="mj-pilihan">{cocok.map((m) => <button key={m.id} type="button" onClick={() => { onPilih(m.id); setKata(''); }}><i className="mj-av" data-pihak="mitra">{m.name.charAt(0).toUpperCase()}</i><span>{m.name}<small>{[m.agent_code, m.email].filter(Boolean).join(', ')}</small></span></button>)}{mitra && !cocok.length && <p className="mj-sepi">Tidak ada mitra dengan kata itu.</p>}</div>}
        </>
      )}
    </Kolom>
  );
};

const FormPolis: React.FC<{ awal: OfflineCase | null; gantiDari?: OfflineCase | null; onKembali: () => void; onSelesai: (c: OfflineCase, diajukan: boolean) => void }> = ({ awal, gantiDari, onKembali, onSelesai }) => {
  const [c, setC] = useState<OfflineCase | null>(awal);
  const [f, setF] = useState<Isian>(() => isiAwal(awal ?? gantiDari));
  const [galat, setGalat] = useState<Record<string, string>>({});
  const [umum, setUmum] = useState('');
  const [sibuk, setSibuk] = useState<'' | 'simpan' | 'ajukan' | 'baca'>('');
  const [mitra, setMitra] = useState<SpUser[] | null>(null);
  const [asuransi, setAsuransi] = useState<AsuransiPilihan[]>([]);
  const [hitung, setHitung] = useState<OfflineQuote | null>(null);
  const [bacaan, setBacaan] = useState<OfflineReading | null>(null);
  const [polisBaru, setPolisBaru] = useState<File | null>(null);
  const kunci = useRef(crypto.randomUUID());

  useEffect(() => {
    let hidup = true;
    void getAllAgents().then((a) => { if (hidup) setMitra(a.filter((x) => x.role === 'AGENT')); });
    void mintaAsuransi().then((a) => { if (hidup) setAsuransi(a); });
    return () => { hidup = false; };
  }, []);
  const ubah = useCallback(<K extends keyof Isian>(k: K, v: Isian[K]) => {
    setF((x) => ({ ...x, [k]: v })); setUmum('');
    setGalat((g) => { if (!(k in g)) return g; const { [k as string]: _hapus, ...sisa } = g; return sisa; });
  }, []);

  // Angka di samping selalu hasil hitungan server, bukan hitungan layar.
  const kirim = useMemo(() => keKirim(f), [f]);
  const siap = !!f.agent_id && !!f.base_premium;
  useEffect(() => {
    if (!siap) { setHitung(null); return; }
    let hidup = true;
    const t = window.setTimeout(() => { quoteOfflinePolicy(kirim).then((h) => { if (hidup) setHitung(h); }).catch(() => { /* angka lama tetap tampil */ }); }, 350);
    return () => { hidup = false; window.clearTimeout(t); };
  }, [kirim, siap]);

  const simpan = async (): Promise<OfflineCase> => {
    const hasil = await saveOfflinePolicy({ ...kirim, ...(c ? { id: c.id, version: c.version } : { request_key: kunci.current, replaces_id: gantiDari?.id ?? null }) });
    setC(hasil);
    return hasil;
  };
  const tangkap = (e: unknown) => {
    const kolom = e instanceof OfflineError ? e.fields : {};
    setGalat(kolom);
    setUmum(kalimat(e, 'Belum tersimpan. Coba lagi.'));
    const pertama = Object.keys(kolom)[0];
    if (pertama) requestAnimationFrame(() => document.getElementById(`pm-${pertama}`)?.focus());
  };

  const terapkan = (b: OfflineReading) => {
    setF((x) => {
      const y = { ...x } as unknown as Record<string, unknown>;
      // Hanya kolom yang masih kosong yang diisi; ketikan orang tidak ditimpa.
      for (const [k, v] of Object.entries(b.fields)) if (k === 'product_line' ? !x.policy_number : !teks(y[k])) y[k] = teks(v);
      if (b.insurer_id && !x.insurer_id) y.insurer_id = b.insurer_id;
      return y as unknown as Isian;
    });
    setBacaan(b);
  };
  // Foto langsung dibaca Pathy; berkasnya sendiri disimpan bersama catatannya.
  const pilihPolis = async (berkas: File) => {
    const salah = checkOfflineFile(berkas);
    if (salah) { setUmum(salah); return; }
    setPolisBaru(berkas); setUmum(''); setBacaan(null);
    if (!berkas.type.startsWith('image/')) return;
    setSibuk('baca');
    try { terapkan(await readOfflineImage(berkas)); } catch (e) { setUmum(kalimat(e, 'Pathy belum bisa membaca foto ini. Isi manual dulu.')); } finally { setSibuk(''); }
  };
  const jalankan = async (ajukan: boolean) => {
    setSibuk(ajukan ? 'ajukan' : 'simpan'); setUmum(''); setGalat({});
    try {
      let x = await simpan();
      if (polisBaru) {
        const { id } = await uploadOfflineDocument(x.id, 'POLICY', polisBaru);
        x = { ...x, documents: [...x.documents.filter((d) => d.id !== id), { id, kind: 'POLICY', file_name: polisBaru.name, mime: polisBaru.type, size_bytes: polisBaru.size, created_at: new Date().toISOString(), by: null }] };
        setC(x); setPolisBaru(null);
      }
      if (ajukan) x = await submitOfflinePolicy(x.id, x.version);
      onSelesai(x, ajukan);
    } catch (e) { tangkap(e); } finally { setSibuk(''); }
  };

  const jenis = PRODUCT_LINES[f.product_line];
  const T = (k: (typeof TEKS)[number], label: string, o: { wajib?: boolean; lebar?: boolean; type?: string; contoh?: string; max?: string } = {}) => (
    <Kolom label={label} nama={k} galat={galat[k]} wajib={o.wajib} lebar={o.lebar}>{(p) => <input {...p} type={o.type ?? 'text'} max={o.max} value={f[k]} onChange={(e) => ubah(k, e.target.value)} placeholder={o.contoh} autoComplete="off" />}</Kolom>
  );
  const R = (k: (typeof UANG)[number] | 'sum_insured', label: string, o: { wajib?: boolean; ket?: string; lebar?: boolean } = {}) => (
    <Kolom label={label} nama={k} galat={galat[k]} wajib={o.wajib} ket={o.ket} lebar={o.lebar}>{(p) => <Uang {...p} nilai={f[k]} onUbah={(v) => ubah(k, v)} />}</Kolom>
  );
  const adaTarif = !!hitung?.suggested;
  const isiTarif = f.pakaiSendiri || (!!hitung && !adaTarif);
  const polis = c?.documents.filter((d) => d.kind === 'POLICY') ?? [];
  const total = hitung?.total_premium;

  return (
    <div className="mj-wadah mj-hal mj-pm">
      <Tombol kecil jenis="polos" onClick={onKembali}><ArrowLeft size={17} aria-hidden />Kembali ke daftar</Tombol>
      {c?.status === 'RETURNED' && c.decision_note && <p className="mj-galat" role="status"><span>Dikembalikan: {c.decision_note}</span></p>}
      <div className="mj-kolom" data-kolom="isi">
        <div className="mj-tumpuk">
          <section className="mj-lbr" aria-label="Berkas polis">
            <header><div><h2>Berkas polis</h2><p>Polis asli dari asuransi. Tanpa berkas ini catatan belum bisa diajukan.</p></div></header>
            <DaftarBerkas berkas={polis} />
            {polisBaru && <p className="mj-terunggah"><Check size={17} aria-hidden />{polisBaru.name}, ikut tersimpan bersama catatan ini.</p>}
            <Jatuhkan judul={sibuk === 'baca' ? 'Pathy membaca polisnya' : polis.length || polisBaru ? 'Ganti berkas' : 'Pilih atau seret polis ke sini'} ket="PDF atau foto, paling besar 10 MB. Foto dibaca Pathy." sibuk={sibuk === 'baca'} onPilih={(x) => void pilihPolis(x)} />
            {bacaan && (
              <p className="mj-pathy" role="status"><Sparkles size={18} aria-hidden /><span>
                Pathy mengisi {Object.keys(bacaan.fields).length} kolom dari polis. Periksa lagi sebelum diajukan.
                {bacaan.mismatch && ` Total di polis ${rupiah(bacaan.total_read)}, beda dengan jumlah kolomnya.`}
                {bacaan.insurer_name && !bacaan.insurer_id && ` ${bacaan.insurer_name} belum ada di daftar asuransi.`}
              </span></p>
            )}
          </section>

          <section className="mj-lbr" aria-label="Siapa dan apa yang dijamin">
            <header><h2>Siapa dan apa yang dijamin</h2></header>
            <div className="mj-form">
              <PilihMitra mitra={mitra} nilai={f.agent_id} galat={galat.agent_id} onPilih={(id) => ubah('agent_id', id)} />
              {T('client_name', 'Nama tertanggung', { wajib: true, lebar: true, contoh: 'Seperti tertulis di polis' })}
              {T('client_phone', 'Telepon tertanggung', { type: 'tel' })}
              {T('client_email', 'Email tertanggung', { type: 'email' })}
              <Kolom label="Jenis polis" nama="product_line" wajib galat={galat.product_line}>{(p) => <select {...p} value={f.product_line} onChange={(e) => ubah('product_line', e.target.value as ProductLine)}>{Object.entries(PRODUCT_LINES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>}</Kolom>
              {T('product_name', 'Nama produk di polis', { contoh: 'Mis. Property All Risk' })}
              {T('object_name', jenis.objek, { wajib: true, lebar: !jenis.alamat })}
              {jenis.alamat && T('object_address', 'Alamat yang dijamin')}
              {R('sum_insured', 'Nilai pertanggungan', { wajib: true, lebar: true })}
            </div>
          </section>

          <section className="mj-lbr" aria-label="Polis">
            <header><h2>Polis</h2></header>
            <div className="mj-form">
              <Kolom label="Perusahaan asuransi" nama="insurer_id" wajib galat={galat.insurer_id} ket={asuransi.length && !f.insurer_id ? 'Belum ada di daftar? Tambahkan di menu Perusahaan asuransi.' : undefined}>{(p) => <select {...p} value={f.insurer_id} onChange={(e) => ubah('insurer_id', e.target.value)}><option value="">Pilih asuransi</option>{asuransi.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}</Kolom>
              {T('policy_number', 'Nomor polis', { wajib: true })}
              {T('start_date', 'Mulai dijamin', { wajib: true, type: 'date' })}
              {T('end_date', 'Berakhir', { wajib: true, type: 'date' })}
              {T('issued_date', 'Tanggal terbit', { wajib: true, type: 'date', max: hariIni() })}
            </div>
          </section>

          <section className="mj-lbr" aria-label="Premi">
            <header><div><h2>Premi</h2><p>Komisi dan koin dihitung dari premi pokok dan perluasan saja, sama seperti order di aplikasi.</p></div></header>
            <div className="mj-form">
              {R('base_premium', 'Premi pokok', { wajib: true })}
              {R('addon_premium', 'Premi perluasan')}
              {R('policy_cost', 'Biaya polis')}
              {R('stamp_duty', 'Materai')}
              {R('other_fees', 'Biaya lain')}
              {R('discount_amount', 'Diskon ke nasabah', { ket: 'Memotong komisi mitra.' })}
              <fieldset className="mj-isian" data-lebar><legend>Nasabah membayar premi ke mana</legend>
                <div className="mj-pilihan mj-pilihan--dua" role="radiogroup" aria-label="Tujuan pembayaran premi">
                  {([['SUREPATH', 'Rekening SurePath', 'SurePath meneruskan ke asuransi'], ['INSURER', 'Langsung ke asuransi', 'SurePath menagih komisinya']] as const).map(([k, a, b]) => (
                    <button key={k} type="button" role="radio" aria-checked={f.payee === k} onClick={() => ubah('payee', k)}><span>{a}<small>{b}</small></span>{f.payee === k && <Check size={18} aria-hidden />}</button>
                  ))}
                </div>
              </fieldset>
              {f.payee === 'INSURER' && <label className="mj-centang" data-lebar><input type="checkbox" checked={f.tahan} onChange={(e) => ubah('tahan', e.target.checked)} /><span>Tahan komisi mitra sampai komisi dari asuransi diterima SurePath</span></label>}
            </div>
          </section>

          <section className="mj-lbr" aria-label="Tarif">
            <header><div><h2>Tarif komisi</h2><p>{adaTarif && !f.pakaiSendiri ? `Tarif mitra ${persen(hitung?.suggested?.rate)} diambil dari menu Produk.` : 'Jenis polis ini belum punya tarif di menu Produk, jadi tarifnya diajukan dengan alasan.'}</p></div></header>
            <div className="mj-form">
              {isiTarif && <>
                <Kolom label="Tarif komisi mitra" nama="commission_rate" wajib galat={galat.commission_rate ?? hitung?.errors.commission_rate} ket="Paling tinggi 30%.">{(p) => <Persen {...p} nilai={f.tarif} onUbah={(v) => ubah('tarif', v)} />}</Kolom>
                <Kolom label="Alasan tarif ini" nama="commission_rate_reason" wajib galat={galat.commission_rate_reason}>{(p) => <input {...p} value={f.alasan} maxLength={300} onChange={(e) => ubah('alasan', e.target.value)} placeholder="Mis. sesuai surat kesepakatan" />}</Kolom>
              </>}
              <Kolom label="Komisi dari asuransi untuk SurePath" nama="insurer_commission_rate" wajib galat={galat.insurer_commission_rate} ket="Hanya terlihat tim keuangan dan admin.">{(p) => <Persen {...p} nilai={f.tarifAsuransi} onUbah={(v) => ubah('tarifAsuransi', v)} />}</Kolom>
              {adaTarif && <label className="mj-centang" data-lebar><input type="checkbox" checked={f.pakaiSendiri} onChange={(e) => ubah('pakaiSendiri', e.target.checked)} /><span>Ajukan tarif lain untuk polis ini</span></label>}
            </div>
          </section>
        </div>

        <aside className="mj-lbr mj-hitung" aria-label="Hasil hitungan" aria-live="polite">
          <header><div><h2>Yang akan dicatat</h2><p>Dihitung otomatis dan tidak bisa diketik.</p></div></header>
          <dl className="mj-data">
            <div><dt>Total premi</dt><dd>{total ? rupiah(total) : '-'}</dd></div>
            <div><dt>Komisi mitra{hitung?.commission_rate ? `, ${persen(hitung.commission_rate)}` : ''}</dt><dd>{hitung?.commission_amount != null ? rupiah(hitung.commission_amount) : '-'}</dd></div>
            <div><dt>Koin{hitung?.coin_rate ? `, tier ${persen(hitung.coin_rate)}` : ''}</dt><dd>{hitung?.coin_reward != null ? koin(hitung.coin_reward) : '-'}</dd></div>
          </dl>
          {!siap && <p className="mj-hal__catatan">Pilih mitra dan isi premi pokok untuk melihat hitungannya.</p>}
          {!!c?.missing?.length && <p className="mj-hal__catatan">Masih kurang: {c.missing.map((m) => m.label.toLowerCase()).join(', ')}.</p>}
          <Galat>{umum}</Galat>
          <div className="mj-aksi">
            <Tombol jenis="utama" sibuk={sibuk === 'ajukan'} disabled={!!sibuk} onClick={() => void jalankan(true)}>Ajukan ke penyetuju</Tombol>
            <Tombol sibuk={sibuk === 'simpan'} disabled={!!sibuk} onClick={() => void jalankan(false)}>Simpan dulu</Tombol>
          </div>
          <p className="mj-hal__catatan">Orang lain yang menyetujui. Setelah itu polis masuk produksi mitra, dan komisinya cair saat premi lunas.</p>
        </aside>
      </div>
    </div>
  );
};

export default FormPolis;
