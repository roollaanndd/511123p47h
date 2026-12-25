import React from 'react';
import {
  ArrowRight, MessageSquare, ScanLine, Calculator,
  ClipboardCheck, ImageOff,
  EyeOff, ShieldCheck, UserCheck, Info,
} from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { PageHero } from './site/kertas';
import { SitePageProps, useT, useSiteTheme, Reveal, SectionLabel } from './site/siteKit';

// ─────────────────────────────────────────────────────────────────────────────
// /ai — "Teknologi AI SurePath"
//
// Every capability listed here maps to code that is live and wired in this
// repo. Deliberate omissions: no model vendor is named (the AI is presented as
// SurePath technology), no invented metrics, no promised settlement times, and
// no capability that is defined but has no caller. Claims that cannot be
// verified from code must not be added to this page.
// ─────────────────────────────────────────────────────────────────────────────

const AITechPage: React.FC<SitePageProps> = (props) => {
  const { onSignIn, navigate, lang } = props;
  const t = useT(lang);
  const th = useSiteTheme(props.darkMode);
  const { cardBg, cardBorder, cardShadow, textMuted, textMain, videoBg2, videoBg3, accent } = th;

  // Capabilities that are live and wired in the product today.
  const CAPABILITIES = [
    {
      Icon: ScanLine, color: '#187038',
      title: t('Baca foto STNK', 'Reads your STNK photo'),
      desc: t(
        'Foto STNK, data kendaraan terisi ke formulir. Nomor polisi, merek, dan model dicocokkan dulu, dan semua kolom tetap bisa kamu ubah.',
        'Snap your STNK and the vehicle details fill the form. Plate, brand, and model are cross-checked, and every field stays editable.',
      ),
      who: t('Nasabah & Mitra', 'Customers & Partners'),
    },
    {
      Icon: ClipboardCheck, color: '#187038',
      title: t('Survei kendaraan lewat foto', 'Vehicle survey by photo'),
      desc: t(
        'Foto kendaraan dari HP dinilai dengan aturan tetap, lalu ditelaah tim kami. Tidak perlu menunggu surveyor datang.',
        'Vehicle photos from your phone are scored by fixed rules, then reviewed by our team. No waiting for a surveyor visit.',
      ),
      who: t('Nasabah & Mitra', 'Customers & Partners'),
    },
    {
      Icon: ImageOff, color: '#187038',
      title: t('Cek keaslian foto klaim', 'Claim photo checks'),
      desc: t(
        'Foto klaim diperiksa dari tanda edit dan foto yang dipakai ulang. Hasilnya catatan untuk tim kami, bukan penolakan otomatis.',
        'Claim photos are checked for edits and reuse. The result is a note for our team, not an automatic rejection.',
      ),
      who: t('Nasabah', 'Customers'),
    },
    {
      Icon: Calculator, color: '#187038',
      title: t('Perkiraan biaya perbaikan', 'Repair cost estimate'),
      desc: t(
        'Dari kerusakan yang kamu ceritakan, keluar perkiraan biaya per bagian. Angkanya indikatif; besaran klaim tetap diputuskan perusahaan asuransi.',
        'From the damage you describe, you get a per-part cost estimate. It is indicative; the insurer decides the claim amount.',
      ),
      who: t('Nasabah', 'Customers'),
    },
    {
      Icon: MessageSquare, color: '#187038',
      title: t('Pathy, asisten AI', 'Pathy, the AI helper'),
      desc: t(
        'Menjawab soal produk, polis, dan klaim dengan bahasa sehari-hari, dan bisa menyiapkan penawaran. Pathy tidak bisa membayar, membatalkan polis, atau menyetujui klaim.',
        'Answers questions on products, policies, and claims in plain words, and can prepare a quote. Pathy cannot pay, cancel a policy, or approve a claim.',
      ),
      who: t('Nasabah & Mitra', 'Customers & Partners'),
    },
  ];

  // Safeguards, each one implemented in code.
  const SAFEGUARDS = [
    {
      Icon: UserCheck,
      title: t('Manusia yang memutuskan', 'Humans make the decisions'),
      desc: t(
        'AI tidak pernah membuat keputusan akhir. Penerbitan polis, persetujuan klaim, dan pembayaran selalu lewat manusia, di pihak kami dan di perusahaan asuransi.',
        'AI never makes the final call. Policy issuance, claim approval, and payouts always go through people, on our side and at the insurer.',
      ),
    },
    {
      Icon: EyeOff,
      title: t('Data pribadi dijaga', 'Personal data protected'),
      desc: t(
        'Nomor KTP, telepon, email, kartu, dan rekening disaring sebelum teks diproses AI, lalu disaring lagi sebelum jawaban tampil.',
        'ID, phone, email, card, and account numbers are filtered before text reaches the AI, and again before the answer is shown.',
      ),
    },
    {
      Icon: ShieldCheck,
      title: t('Tetap jalan saat AI terganggu', 'Keeps going when AI fails'),
      desc: t(
        'Kalau pemeriksaan AI gagal, kamu tetap bisa lanjut dengan isi manual, dan tidak ada pengajuan yang ditolak hanya karena sistem bermasalah.',
        'If an AI check fails you can carry on by entering details yourself, and no submission is rejected just because a system is down.',
      ),
    },
  ];

  // Concrete before/after, phrased without promised timings.
  const BEFORE_AFTER = [
    {
      step: t('Mengisi data kendaraan', 'Entering vehicle data'),
      before: t('Mengetik ulang 15 kolom dari STNK, satu per satu', 'Retyping 15 fields from the registration document, one by one'),
      after: t('Foto STNK, data terisi, kamu tinggal cek dan ubah', 'Photograph it, the fields fill in, you review and correct'),
    },
    {
      step: t('Survei kendaraan', 'Vehicle survey'),
      before: t('Menunggu jadwal surveyor datang ke lokasi', 'Waiting for a surveyor to be scheduled to your location'),
      after: t('Foto kendaraan dari HP, dinilai lalu ditelaah tim kami', 'Photos from your phone, assessed then reviewed by our team'),
    },
    {
      step: t('Mengajukan klaim', 'Filing a claim'),
      before: t('Mengisi formulir panjang tanpa gambaran biaya sama sekali', 'Filling long forms with no idea of the cost involved'),
      after: t('Unggah foto, dapat estimasi indikatif sejak awal proses', 'Upload photos, get an indicative estimate early in the process'),
    },
    {
      step: t('Memeriksa keaslian dokumen klaim', 'Verifying claim document authenticity'),
      before: t('Pemeriksaan manual satu per satu, foto lama sulit terdeteksi', 'Manual checks one by one; reused photos are hard to spot'),
      after: t('Foto yang dipakai ulang tertandai otomatis untuk ditelaah', 'Reused photos are flagged automatically for review'),
    },
  ];

  return (
    <SiteLayout {...props} active="ai">

      <PageHero
        eyebrow={t('Teknologi AI', 'AI technology')}
        title={t('AI yang bekerja di balik layar.', 'AI that works in the background.')}
        lead={t(
          'Kami memakai AI untuk menghapus pekerjaan yang membosankan dan mudah salah: mengetik ulang dokumen, menunggu survei, menebak biaya. Bukan untuk menggantikan orang yang memutuskan.',
          'We use AI to remove the tedious, error-prone work: retyping documents, waiting for surveys, guessing at costs. Not to replace the people who decide.',
        )}
        video="hero"
        videoLabel={t('Perisai SurePath dari garis cahaya', 'The SurePath shield drawn in light')}
      />

      {/* ─── Capabilities ─── */}
      <section className="pb-24 px-5" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-6xl mx-auto pt-16">
          <Reveal>
            <h2 className="font-bold leading-tight tracking-tight mb-3 text-center" style={{ fontSize: 'clamp(1.5rem,3.5vw,2.25rem)', color: textMain }}>
              {t('Yang sudah berjalan hari ini', 'What is running today')}
            </h2>
            <p className="text-sm text-center max-w-xl mx-auto mb-12" style={{ color: textMuted }}>
              {t(
                'Lima kemampuan ini sudah aktif di SurePath sekarang, bukan rencana.',
                'These five capabilities are live in SurePath today, not roadmap items.',
              )}
            </p>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {CAPABILITIES.map((c, i) => (
              <Reveal key={c.title} delay={i * 50}>
                <div className="spx-card rounded-2xl h-full p-7 flex flex-col"
                  style={{ background: cardBg, border: `1px solid ${cardBorder}`, boxShadow: cardShadow, ['--spx-accent' as string]: c.color }}>
                  <div className="flex items-start gap-4 mb-4">
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ background: `${c.color}14`, border: `1px solid ${c.color}30` }}>
                      <c.Icon size={20} style={{ color: c.color }} />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-base leading-tight mb-1" style={{ color: textMain }}>{c.title}</h3>
                      <span className="text-2xs font-bold " style={{ color: c.color }}>{c.who}</span>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: textMuted }}>{c.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Before / after ─── */}
      <section className="py-20 px-5" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-5xl mx-auto">
          <Reveal>
            <SectionLabel darkMode={props.darkMode}>{t('Bedanya di Mana', 'What Changes')}</SectionLabel>
            <h2 className="font-bold leading-tight tracking-tight mb-10" style={{ fontSize: 'clamp(1.5rem,3.5vw,2.25rem)', color: textMain }}>
              {t('Pekerjaan yang ', 'The work we ')}{t('kami hilangkan', 'take away')}
            </h2>
          </Reveal>

          <div className="space-y-3">
            {BEFORE_AFTER.map((row, i) => (
              <Reveal key={row.step} delay={i * 60}>
                <div className="rounded-2xl p-6 grid grid-cols-1 md:grid-cols-[1fr_1.3fr_1.3fr] gap-4 md:gap-6 md:items-center"
                  style={{ background: cardBg, border: `1px solid ${cardBorder}` }}>
                  <p className="font-bold text-sm" style={{ color: textMain }}>{row.step}</p>
                  <div className="flex items-start gap-2.5">
                    <span className="text-2xs font-bold  mt-1 flex-shrink-0" style={{ color: textMuted, opacity: 0.7 }}>
                      {t('Dulu', 'Before')}
                    </span>
                    <p className="text-sm leading-relaxed" style={{ color: textMuted }}>{row.before}</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="text-2xs font-bold  mt-1 flex-shrink-0" style={{ color: accent }}>
                      {t('Kini', 'Now')}
                    </span>
                    <p className="text-sm leading-relaxed font-medium" style={{ color: textMain }}>{row.after}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Safeguards ─── */}
      <section className="py-24 px-5" style={{ background: videoBg2, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-6xl mx-auto">
          <Reveal>
            <SectionLabel darkMode={props.darkMode}>{t('Batas & Pengaman', 'Limits & Safeguards')}</SectionLabel>
            <h2 className="font-bold leading-tight tracking-tight mb-3" style={{ fontSize: 'clamp(1.5rem,3.5vw,2.25rem)', color: textMain }}>
              {t('Bagaimana AI kami ', 'How our AI is ')}{t('dijaga', 'kept in check')}
            </h2>
            <p className="text-sm max-w-2xl mb-12 leading-relaxed" style={{ color: textMuted }}>
              {t(
                'Asuransi menyangkut uang dan data pribadi orang. Karena itu pembatas di bawah ini kami tulis sebagai aturan sistem, bukan sekadar janji.',
                'Insurance involves people’s money and personal data. That is why the boundaries below are written as system rules, not merely as promises.',
              )}
            </p>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {SAFEGUARDS.map((sg, i) => (
              <Reveal key={sg.title} delay={i * 50}>
                <div className="rounded-2xl h-full p-6"
                  style={{ background: cardBg, border: `1px solid ${cardBorder}`, boxShadow: cardShadow }}>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                    style={{ background: `${accent}14`, border: `1px solid ${accent}28` }}>
                    <sg.Icon size={18} style={{ color: accent }} />
                  </div>
                  <h3 className="font-bold text-sm mb-2 leading-tight" style={{ color: textMain }}>{sg.title}</h3>
                  <p className="text-sm leading-relaxed" style={{ color: textMuted }}>{sg.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>

          {/* Honest note + link to the T&C clause that already discloses this */}
          <Reveal>
            <div className="mt-10 flex items-start gap-3 p-6 rounded-2xl"
              style={{ background: cardBg, border: `1px solid ${cardBorder}` }}>
              <Info size={16} className="flex-shrink-0 mt-0.5" style={{ color: textMuted }} />
              <p className="text-xs leading-relaxed" style={{ color: textMuted }}>
                {t(
                  'Perlu jujur: sistem AI bisa keliru. Karena itu setiap hasil pembacaan dokumen bisa kamu ubah, setiap estimasi biaya bersifat indikatif, dan keputusan final atas polis maupun klaim tetap berada pada perusahaan asuransi berizin OJK yang menerbitkan polis kamu. Rincian penggunaan AI juga kami cantumkan di ',
                  'To be straightforward: AI systems can be wrong. That is why every document reading is editable by you, every cost estimate is indicative, and the final decision on a policy or claim remains with the OJK-licensed insurer that issues your policy. The details of our AI use are also set out in our ',
                )}
                <button onClick={() => navigate('/terms')} className="font-bold underline underline-offset-2" style={{ color: accent }}>
                  {t('Syarat & Ketentuan', 'Terms & Conditions')}
                </button>
                {t(' dan ', ' and ')}
                <button onClick={() => navigate('/privacy')} className="font-bold underline underline-offset-2" style={{ color: accent }}>
                  {t('Kebijakan Privasi', 'Privacy Policy')}
                </button>
                {t('.', '.')}
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ─── CTA ─── */}
      <section className="py-24 px-5" style={{ background: videoBg3, borderTop: `1px solid ${cardBorder}` }}>
        <div className="max-w-3xl mx-auto text-center">
          <Reveal>
            <SectionLabel darkMode={props.darkMode}>{t('Coba Sendiri', 'Try It Yourself')}</SectionLabel>
            <h2 className="font-bold leading-tight tracking-tight mb-5" style={{ fontSize: 'clamp(1.75rem,4vw,2.75rem)', color: textMain }}>
              {t('Rasakan bedanya ', 'Feel the difference ')}{t('tanpa daftar', 'without signing up')}
            </h2>
            <p className="text-sm mb-8 max-w-xl mx-auto leading-relaxed" style={{ color: textMuted }}>
              {t(
                'Hitung estimasi premi kendaraanmu dengan tarif resmi OJK, atau mulai pengajuan dan lihat sendiri bagaimana data STNK terisi dari satu foto.',
                'Estimate your vehicle premium using official OJK rates, or start a submission and see for yourself how registration data fills in from a single photo.',
              )}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button onClick={() => navigate('/kalkulator')}
                className="flex items-center gap-2 px-8 py-4 rounded-xl text-sm font-bold text-white transition-all hover:scale-[1.03] active:scale-95"
                style={{ background: accent }}>
                {t('Hitung Premi Gratis', 'Calculate Premium Free')} <ArrowRight size={15} />
              </button>
              <button onClick={onSignIn}
                className="flex items-center gap-2 px-8 py-4 rounded-xl text-sm font-bold transition-all hover:scale-[1.03] active:scale-95"
                style={{ background: cardBg, border: `1px solid ${cardBorder}`, color: textMain }}>
                {t('Mulai Pengajuan', 'Start a Submission')} <ArrowRight size={15} />
              </button>
            </div>
          </Reveal>
        </div>
      </section>

    </SiteLayout>
  );
};

export default AITechPage;
