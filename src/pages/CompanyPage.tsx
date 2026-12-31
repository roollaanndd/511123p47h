import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { PageHero, PaperIkon, PaperStage, SkReveal, PaperHills, PaperLeaves, IkonName, SceneName } from './site/kertas';
import { SitePageProps, useT } from './site/siteKit';
import { trackEvent } from '../analytics';
import { SUREPATH_EMAIL, surepathWhatsAppUrl } from '../../constants';

/* Halaman untuk perusahaan (B2B), v2.95.
 *
 * Setiap kalimat di sini dicocokkan dengan Portal Perusahaan yang tayang
 * (`components/b2b/`): order satuan dengan tarif armada yang terhitung saat
 * mengisi, pindai STNK (`stnk-ocr`), analisa foto Pathy untuk kendaraan bekas
 * (`verify-survey-photos`), impor massal dari Excel dengan premi per unit,
 * perbandingan penawaran, Kalender Armada, klaim, dan Analitik. Akun dibuka
 * oleh admin SurePath, jadi ajakannya adalah menghubungi tim, bukan mendaftar
 * sendiri. Pembayaran online tidak disebut karena penyedianya belum aktif. */

const CompanyPage: React.FC<SitePageProps> = (props) => {
  const { navigate, lang } = props;
  const t = useT(lang);

  const pesan = t(
    'Halo SurePath, saya ingin membuka akun Portal Perusahaan untuk asuransi kendaraan armada.',
    'Hello SurePath, I would like to open a Company Portal account for fleet vehicle insurance.',
  );
  // WhatsApp mengikuti saklar di constants.ts; selama mati, ajakannya lewat email.
  const waHref = surepathWhatsAppUrl(pesan);
  const mailHref = `mailto:${SUREPATH_EMAIL}?subject=${encodeURIComponent('Portal Perusahaan')}&body=${encodeURIComponent(pesan)}`;
  const mintaHref = waHref ?? mailHref;
  const keluar = waHref ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  const openPortal = (e: React.MouseEvent) => { e.preventDefault(); trackEvent('company_cta_click', { label: 'portal' }); navigate('/b2bapps'); };

  const can: { ikon: IkonName; title: string; desc: string }[] = [
    { ikon: 'mobil', title: t('Premi tiap unit, saat Anda mengisi', 'A premium per vehicle, as you type'), desc: t('Isi jenis kendaraan, harga, wilayah, dan perlindungan. Tarif armada yang berlaku untuk perusahaan Anda langsung dipakai, lengkap dengan diskon, biaya admin, dan premi minimum.', 'Enter the vehicle type, value, region, and cover. The fleet rate for your company is applied at once, with discount, admin fee, and minimum premium.') },
    { ikon: 'kargo', title: t('Banyak unit dari satu file', 'Many vehicles from one file'), desc: t('Unggah daftar kendaraan dari Excel atau CSV, cocokkan kolomnya, lalu lihat premi per unit dan totalnya. Hasil hitungannya bisa diunduh sebagai penawaran Excel.', 'Upload a vehicle list from Excel or CSV, match the columns, then see the premium per vehicle and the total. The result downloads as an Excel quotation.') },
    { ikon: 'ai', title: t('STNK dibaca, foto diperiksa', 'STNK read, photos checked'), desc: t('Foto STNK mengisi data kendaraan. Untuk kendaraan bekas, Pathy memeriksa foto kendaraannya sebelum berkas dikirim.', 'An STNK photo fills in the vehicle data. For used vehicles, Pathy checks the vehicle photos before the file is sent.') },
    { ikon: 'toko', title: t('Mobil, motor, dan alat berat', 'Cars, motorcycles, and heavy equipment'), desc: t('Ajukan per unit atau per batch. Kebutuhan lain bisa diajukan lewat Pengajuan Lain dan penawarannya dibandingkan berdampingan.', 'Submit per vehicle or per batch. Other needs go through Other Requests, and the offers are compared side by side.') },
    { ikon: 'rumah', title: t('Kalender Armada', 'Fleet Calendar'), desc: t('Lihat kapan polis tiap kendaraan berakhir supaya perpanjangan tidak terlewat.', 'See when each vehicle\u2019s policy ends so no renewal is missed.') },
    { ikon: 'diri', title: t('Klaim di tempat yang sama', 'Claims in the same place'), desc: t('Laporkan kejadian dengan foto dari portal dan ikuti setiap tahapnya sampai keputusan perusahaan asuransi.', 'Report an incident with photos from the portal and follow each stage until the insurer decides.') },
  ];

  const steps: { scene: SceneName; title: string; desc: string }[] = [
    { scene: 'klien', title: t('Akun dibuka', 'Account opened'), desc: t('Hubungi tim SurePath. Kami memeriksa data perusahaan, menyiapkan tarif armada, dan membuka akun Portal Perusahaan.', 'Contact the SurePath team. We check the company details, set up the fleet rate, and open your Company Portal account.') },
    { scene: 'penawaran', title: t('Anda mengajukan', 'You submit'), desc: t('Masukkan unit satu per satu atau sekaligus dari file. Premi terlihat sebelum Anda mengirim.', 'Add vehicles one by one or all at once from a file. You see the premium before you send.') },
    { scene: 'pasang', title: t('Polis diterbitkan', 'Policy issued'), desc: t('Perusahaan asuransi mitra meninjau berkas dan menerbitkan polis. Status setiap berkas terlihat di Beranda portal.', 'The partner insurer reviews the file and issues the policy. Every file\u2019s status shows on the portal home screen.') },
  ];

  return (
    <SiteLayout {...props} active="perusahaan">

      <PageHero
        eyebrow={t('Untuk bank, fintech, perusahaan pembiayaan, dan pemilik armada', 'For banks, fintechs, finance companies, and fleet owners')}
        title={t('Asuransi armada tanpa menghitung manual.', 'Fleet insurance without manual sums.')}
        lead={t('Portal Perusahaan menghitung premi tiap kendaraan dari tarif OJK, membaca STNK, memeriksa foto, dan meneruskan berkas ke perusahaan asuransi mitra. Anda tinggal memilih dan memantau.', 'The Company Portal prices every vehicle from OJK rates, reads STNKs, checks photos, and passes the file to a partner insurer. You choose and keep track.')}
        actions={<>
          <a href={mintaHref} {...keluar} onClick={() => trackEvent('company_cta_click', { label: waHref ? 'whatsapp' : 'email' })} className="sk-btn sk-btn--primary">{t('Minta akun perusahaan', 'Request a company account')} <ArrowRight size={18} /></a>
          <a href="/b2bapps" onClick={openPortal} className="sk-btn sk-btn--ghost">{t('Masuk ke portal', 'Sign in to the portal')}</a>
        </>}
        video="bg1"
        videoLabel={t('Jalan raya dilihat dari dalam mobil', 'A road seen from inside a car')}
      />

      {/* ─── Yang bisa dilakukan ─── */}
      <section className="sk-section">
        <div className="sk-wrap">
          <SkReveal className="sk-head">
            <span className="sk-eyebrow">{t('Di dalam portal', 'Inside the portal')}</span>
            <h2 className="sk-h2">{t('Yang biasanya makan waktu, sekarang terhitung sendiri.', 'What used to take time now works itself out.')}</h2>
          </SkReveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {can.map((c, i) => (
              <SkReveal key={c.title} delay={(i % 3) * 70}>
                <div className="sk-card sk-card__pad h-full">
                  <PaperIkon name={c.ikon} size="sm" />
                  <h3 className="sk-h3 mt-4">{c.title}</h3>
                  <p className="sk-small" style={{ margin: '8px 0 0' }}>{c.desc}</p>
                </div>
              </SkReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Alur ─── */}
      <section className="sk-section sk-forest" style={{ paddingTop: 'clamp(110px, 12vw, 170px)', paddingBottom: 'clamp(90px, 10vw, 140px)' }}>
        <PaperHills tone="forest" top />
        <PaperLeaves set="dark" />
        <div className="sk-wrap">
          <SkReveal className="sk-head sk-on-dark">
            <span className="sk-eyebrow">{t('Mulai', 'Getting started')}</span>
            <h2 className="sk-h2">{t('Tiga langkah dari akun sampai polis.', 'Three steps from account to policy.')}</h2>
          </SkReveal>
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
        </div>
      </section>

      {/* ─── Yang perlu diketahui ─── */}
      <section className="sk-section">
        <div className="sk-wrap grid gap-10 lg:grid-cols-2 items-start">
          <SkReveal>
            <span className="sk-eyebrow">{t('Yang perlu Anda ketahui', 'Good to know')}</span>
            <h2 className="sk-h2">{t('SurePath menyiapkan, perusahaan asuransi memutuskan.', 'SurePath prepares, the insurer decides.')}</h2>
            <p className="sk-body mt-4">{t('SurePath adalah platform teknologi, bukan perusahaan asuransi. Polis diterbitkan dan klaim diputuskan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK.', 'SurePath is a technology platform, not an insurer. Policies are issued and claims decided by partner insurers licensed and supervised by OJK.')}</p>
          </SkReveal>
          <SkReveal delay={80}>
            <ul className="space-y-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {[
                t('Angka di layar adalah hitungan awal. Premi akhir dihitung ulang di server dan ditetapkan perusahaan asuransi.', 'Figures on screen are a first calculation. The final premium is recalculated on the server and set by the insurer.'),
                t('Data kendaraan dan tertanggung hanya terlihat oleh akun perusahaan Anda, tim SurePath, dan perusahaan asuransi yang menangani berkasnya.', 'Vehicle and insured data is visible only to your company account, the SurePath team, and the insurer handling the file.'),
                t('Kendaraan baru cukup dengan BSTK atau faktur. Kendaraan bekas memerlukan foto.', 'New vehicles need only the delivery note or invoice. Used vehicles need photos.'),
              ].map(x => (
                <li key={x} className="flex items-start gap-3 sk-body">
                  <span className="mt-1 grid place-items-center w-6 h-6 rounded-full flex-shrink-0" style={{ background: '#EEF6E2' }}><Check size={14} color="#187038" strokeWidth={3} /></span>{x}
                </li>
              ))}
            </ul>
          </SkReveal>
        </div>
      </section>

      {/* ─── Ajakan ─── */}
      <section className="sk-section" style={{ paddingTop: 0 }}>
        <div className="sk-wrap">
          <SkReveal>
            <div className="sk-card sk-forest overflow-hidden grid lg:grid-cols-2 items-center" style={{ boxShadow: 'var(--sk-shadow-3)' }}>
              <div className="sk-card__pad lg:p-12 sk-on-dark" style={{ position: 'relative', zIndex: 2 }}>
                <h2 className="sk-h2">{t('Ceritakan armada Anda.', 'Tell us about your fleet.')}</h2>
                <p className="sk-body mt-4">{t(`Jumlah unit, jenis kendaraan, dan wilayahnya cukup untuk memulai. ${waHref ? 'Tim SurePath membalas lewat WhatsApp atau email.' : 'Tim SurePath membalas lewat email.'}`, `The number of vehicles, their type, and region are enough to start. ${waHref ? 'The SurePath team replies by WhatsApp or email.' : 'The SurePath team replies by email.'}`)}</p>
                <div className="mt-7 flex flex-wrap gap-3">
                  {waHref && <a href={waHref} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent('company_cta_click', { label: 'whatsapp-bawah' })} className="sk-btn sk-btn--primary">{t('Chat lewat WhatsApp', 'Chat on WhatsApp')} <ArrowRight size={18} /></a>}
                  <a href={mailHref} onClick={() => trackEvent('company_cta_click', { label: 'email-bawah' })} className={`sk-btn ${waHref ? 'sk-btn--ghost' : 'sk-btn--primary'}`}>{SUREPATH_EMAIL}</a>
                </div>
              </div>
              <div className="p-3 lg:p-5" style={{ position: 'relative', zIndex: 2 }}><PaperStage name="klaim" /></div>
            </div>
          </SkReveal>
        </div>
      </section>

    </SiteLayout>
  );
};

export default CompanyPage;
