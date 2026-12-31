import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { PageHero, PaperStage, PaperIkon, SkReveal, PaperLeaves, IkonName, SceneName } from './site/kertas';
import { SitePageProps, useT, useWebsiteConfig } from './site/siteKit';

/* Cara kerja (v2.95). Satu alur berkas untuk tiga pihak: perusahaan atau mitra
 * mengajukan, SurePath dan Pathy memeriksa, perusahaan asuransi memutuskan.
 * Isinya mengikuti aturan Meja kerja (`services/berkas.ts`: setiap berkas tahu
 * giliran siapa) dan alur order yang tayang sejak v2.100.0, termasuk perbaikan
 * setelah ditolak. Tidak menyebut pembayaran online, yang belum aktif. */

const HowItWorksPage: React.FC<SitePageProps> = (props) => {
  const { navigate, lang } = props;
  const t = useT(lang);
  const config = useWebsiteConfig('how_it_works');
  const go = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };

  const steps: { scene: SceneName; title: string; desc: string }[] = [
    { scene: 'stnk', title: t('Pengajuan dibuat', 'A submission is made'), desc: t('Perusahaan mengisi Portal Perusahaan atau mengunggah file armada. Mitra memotret STNK nasabah di Apps Mitra. Premi terlihat sebelum dikirim.', 'A company fills in the Company Portal or uploads a fleet file. A partner snaps the customer\u2019s STNK in the Partner app. The premium shows before sending.') },
    { scene: 'verifikasi', title: t('SurePath memeriksa', 'SurePath checks'), desc: t('Pathy menilai foto kendaraan dengan aturan tetap. Tim SurePath memastikan dokumen lengkap dan meneruskan berkas ke perusahaan asuransi yang dipilih.', 'Pathy scores the vehicle photos against fixed rules. The SurePath team makes sure the documents are complete and passes the file to the chosen insurer.') },
    { scene: 'pasang', title: t('Perusahaan asuransi memutuskan', 'The insurer decides'), desc: t('Perusahaan asuransi menyetujui dan mengunggah e-polis, meminta foto tambahan, atau menolak dengan alasan tertulis.', 'The insurer approves and uploads the e-policy, asks for more photos, or declines with a written reason.') },
  ];

  const parties: { ikon: IkonName; title: string; href: string; items: string[] }[] = [
    { ikon: 'toko', title: t('Perusahaan', 'Companies'), href: '/perusahaan', items: [
      t('Premi tiap unit terhitung saat mengisi', 'Each vehicle\u2019s premium appears as you type'),
      t('Banyak unit sekaligus dari Excel', 'Many vehicles at once from Excel'),
      t('Kalender Armada untuk perpanjangan', 'Fleet Calendar for renewals'),
    ] },
    { ikon: 'gadget', title: t('Mitra', 'Partners'), href: '/agents', items: [
      t('Foto STNK mengisi data kendaraan', 'An STNK photo fills in the vehicle data'),
      t('Bandingkan dan kirim penawaran ke nasabah', 'Compare and send quotations to customers'),
      t('Komisi tercatat di setiap polis', 'Commission recorded on every policy'),
    ] },
    { ikon: 'diri', title: t('Perusahaan asuransi', 'Insurers'), href: '/partnership', items: [
      t('Hanya berkas untuk perusahaannya sendiri', 'Only files for their own company'),
      t('Mitra tampil dengan kode, bukan nama', 'Partners shown by code, not name'),
      t('Setujui, minta foto, atau tolak dengan alasan', 'Approve, ask for photos, or decline with a reason'),
    ] },
  ];

  return (
    <SiteLayout {...props} active="how-it-works">

      <PageHero
        eyebrow={t('Cara kerja', 'How it works')}
        title={config?.headline || t('Satu berkas, tiga pihak.', 'One file, three parties.')}
        lead={config?.subtitle || t('Setiap pengajuan di SurePath adalah satu berkas yang selalu tahu giliran siapa: pengaju, SurePath, atau perusahaan asuransi. Semua pihak melihat tahap yang sama.', 'Every submission in SurePath is one file that always knows whose turn it is: the submitter, SurePath, or the insurer. Everyone sees the same stage.')}
        video="bg2"
        videoLabel={t('Jalan berliku di perbukitan hijau', 'A winding road through green hills')}
      />

      {/* ─── Alur ─── */}
      <section className="sk-section">
        <div className="sk-wrap">
          <div className="grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <SkReveal key={s.scene} delay={i * 90}>
                <div className="sk-card p-3 h-full">
                  <PaperStage name={s.scene} />
                  <div className="px-3 pt-5 pb-3">
                    <span className="text-sm font-semibold" style={{ color: '#187038' }}>{t('Langkah', 'Step')} {i + 1}</span>
                    <h3 className="sk-h3 mt-1">{s.title}</h3>
                    <p className="sk-body" style={{ margin: '8px 0 0' }}>{s.desc}</p>
                  </div>
                </div>
              </SkReveal>
            ))}
          </div>
          <SkReveal>
            <p className="sk-small mt-8 max-w-2xl">{t('Bila perusahaan asuransi menolak, alasannya tampil di berkas. Pengaju memperbaikinya dan mengirim ulang, lalu perusahaan asuransi memutuskan lagi.', 'If the insurer declines, the reason shows in the file. The submitter fixes it and resends, and the insurer decides again.')}</p>
          </SkReveal>
        </div>
      </section>

      {/* ─── Tiap pihak ─── */}
      <section className="sk-section sk-leafband" >
        <PaperLeaves set="band" />
        <div className="sk-wrap">
          <SkReveal className="sk-head">
            <span className="sk-eyebrow">{t('Siapa melakukan apa', 'Who does what')}</span>
            <h2 className="sk-h2">{t('Tiap pihak punya tempatnya sendiri.', 'Each party has its own place.')}</h2>
          </SkReveal>
          <div className="grid gap-4 md:grid-cols-3">
            {parties.map((p, i) => (
              <SkReveal key={p.href} delay={i * 70}>
                <a href={p.href} onClick={go(p.href)} className="sk-card sk-card__pad h-full flex flex-col gap-4">
                  <PaperIkon name={p.ikon} size="sm" />
                  <span className="sk-h3">{p.title}</span>
                  <ul className="space-y-2 flex-1" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {p.items.map(x => (
                      <li key={x} className="flex items-start gap-2.5 sk-small">
                        <Check size={15} color="#187038" strokeWidth={3} className="mt-0.5 flex-shrink-0" />{x}
                      </li>
                    ))}
                  </ul>
                  <span className="sk-link">{t('Selengkapnya', 'Learn more')} <ArrowRight size={16} /></span>
                </a>
              </SkReveal>
            ))}
          </div>
        </div>
      </section>

    </SiteLayout>
  );
};

export default HowItWorksPage;
