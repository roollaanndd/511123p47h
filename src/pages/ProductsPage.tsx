import React from 'react';
import { ArrowRight, MessageCircle } from 'lucide-react';
import SiteLayout from './site/SiteLayout';
import { SitePageProps, useT, PRODUCTS, useWebsiteConfig } from './site/siteKit';
import { PageHero, PaperIkon, SkReveal, PRODUCT_IKON } from './site/kertas';
import { trackEvent } from '../analytics';

const ProductsPage: React.FC<SitePageProps> = (props) => {
  const { navigate, lang } = props;
  const t = useT(lang);
  const config = useWebsiteConfig('products');
  const go = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };
  const live = PRODUCTS.filter(p => !p.comingSoon);
  const soon = PRODUCTS.filter(p => p.comingSoon);

  return (
    <SiteLayout {...props} active="products">
      <PageHero
        eyebrow={t('Produk', 'Products')}
        title={config?.headline || t('Produk asuransi lewat SurePath.', 'Insurance products through SurePath.')}
        lead={config?.subtitle || t('Produk dari perusahaan asuransi mitra berizin OJK. Asuransi kendaraan sudah bisa diajukan lewat Portal Perusahaan, Apps Mitra, atau tim kami; produk lain segera hadir.', 'Products from OJK-licensed partner insurers. Vehicle insurance can be submitted through the Company Portal, the Partner app, or our team; more products are coming soon.')}
        actions={<a href="/kalkulator" onClick={go('/kalkulator')} className="sk-btn sk-btn--primary">{t('Cek premi mobil', 'Check a car premium')} <ArrowRight size={18} /></a>}
        video="bg1"
        videoLabel={t('Pemandangan jalan tol dari dalam mobil', 'A toll road seen from inside a car')}
      />

      <section className="sk-section" style={{ paddingTop: 32 }}>
        <div className="sk-wrap">
          {live.map(p => (
            <SkReveal key={p.slug}>
              <a href={`/product/${p.slug}`} onClick={e => { trackEvent('product_card_click', { slug: p.slug }); go(`/product/${p.slug}`)(e); }}
                className="sk-card sk-card__pad flex flex-col sm:flex-row sm:items-center gap-6 lg:p-10">
                <PaperIkon name={PRODUCT_IKON[p.slug] || 'mobil'} size="lg" />
                <span className="flex-1">
                  <span className="text-sm font-semibold" style={{ color: '#187038' }}>{t('Bisa diajukan sekarang', 'Available now')}</span>
                  <span className="sk-h2 block mt-1">{p.name}</span>
                  <span className="sk-body block mt-2">{p.sub}. {p.desc}.</span>
                </span>
                <span className="sk-btn sk-btn--primary self-start sm:self-center">{t('Lihat detail', 'See details')} <ArrowRight size={18} /></span>
              </a>
            </SkReveal>
          ))}

          <SkReveal className="sk-head" >
            <h2 className="sk-h2 mt-16" style={{ fontSize: 'clamp(1.5rem,3.4vw,2.25rem)' }}>{t('Segera hadir', 'Coming soon')}</h2>
            <p className="sk-body mt-2">{t('Sedang kami siapkan bersama asuransi mitra. Daftar minat untuk dikabari saat tersedia.', 'Being prepared with partner insurers. Join the waitlist to hear when they open.')}</p>
          </SkReveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {soon.map((p, i) => (
              <SkReveal key={p.slug} delay={i * 60}>
                <a href={`/product/${p.slug}`} onClick={go(`/product/${p.slug}`)} className="sk-card sk-card__pad h-full flex gap-4 items-start">
                  <PaperIkon name={PRODUCT_IKON[p.slug] || 'mobil'} />
                  <span className="flex-1">
                    <span className="sk-h3 block">{p.name}</span>
                    <span className="sk-small block mt-0.5">{p.sub}</span>
                    <span className="sk-body block mt-2" style={{ fontSize: 15 }}>{p.desc}</span>
                    <span className="sk-link mt-3" style={{ fontSize: 15 }}>{t('Daftar minat', 'Join waitlist')} <ArrowRight size={15} /></span>
                  </span>
                </a>
              </SkReveal>
            ))}
          </div>
        </div>
      </section>

      <section className="sk-section sk-section--alt">
        <div className="sk-wrap">
          <SkReveal>
            <div className="sk-card sk-card__pad lg:p-12 flex flex-col lg:flex-row lg:items-center gap-6">
              <PaperIkon name="ai" size="lg" />
              <div className="flex-1">
                <h2 className="sk-h2" style={{ fontSize: 'clamp(1.5rem,3.4vw,2.25rem)' }}>{t('Belum yakin pilih yang mana?', 'Not sure which one to pick?')}</h2>
                <p className="sk-body mt-2">{t('Tanyakan ke tim SurePath. Kami bantu memilih perlindungan untuk kendaraan perusahaan atau nasabah Anda.', 'Ask the SurePath team. We help pick the cover for your company\'s or customer\'s vehicles.')}</p>
              </div>
              <button onClick={() => navigate('/contact')} className="sk-btn sk-btn--primary self-start lg:self-center"><MessageCircle size={18} /> {config?.cta_text || t('Hubungi tim kami', 'Contact our team')}</button>
            </div>
          </SkReveal>
        </div>
      </section>
    </SiteLayout>
  );
};

export default ProductsPage;
