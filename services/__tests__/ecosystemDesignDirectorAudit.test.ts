import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Ecosystem Design Director Audit Guards (Website, Admin, Operator, Customer, B2B)', () => {
  it('Global CSS: fixes inverted dark-mode slate contrast and coarse-pointer button distortion', () => {
    const styles = read('styles.css');
    const portalCss = read('src/styles/portal-modernization.css');

    // Never darken slate-500 to #475569 in dark mode
    expect(styles).not.toContain('.dark .text-slate-500 { color: #475569 !important; }');
    expect(styles).toContain('.dark .sp-equote-light');

    // Button min-height 44px scoped to coarse touch pointers so circular icon buttons never stretch into ovals
    expect(portalCss).toContain('@media (pointer: coarse)');
    expect(portalCss).toContain(':not([class*="h-8"]):not([class*="h-9"])');
  });

  it('Website: fixes mobile dark CTA white-on-white, Trusted Partner card, E-Quotation dark trap, FAB overlap, and video scrims', () => {
    const layout = read('src/pages/site/SiteLayout.tsx');
    const kit = read('src/pages/site/siteKit.tsx');
    const equote = read('components/public/EQuotationPage.tsx');
    const contact = read('src/pages/ContactPage.tsx');
    const staticInfo = read('src/pages/StaticInfoPage.tsx');
    const calc = read('src/pages/PremiumCalculatorPage.tsx');

    // Mobile CTA uses AA emerald instead of text-white on th.textMain (#f8fafc in dark mode)
    expect(layout).not.toContain('style={{ background: th.textMain }}>{t(\'Masuk\'');
    // v2.75: tombol utama memakai kelas kertas (hijau hutan #187038, teks putih).
    expect(layout).toContain('sk-btn sk-btn--primary');
    expect(read('src/styles/site-kertas.css')).toMatch(/\.sk-btn--primary \{ background: var\(--sk-forest\); color: #fff;/);
    // Redundant fixed watermark no longer covers FloatingWhatsApp FAB
    expect(layout).not.toContain('bottom: 12, right: 12, zIndex: 49');

    // Trusted Partner card is high-contrast emerald instead of invisible white-on-lavender
    expect(kit).not.toContain('rgba(124,58,237,0.08)');
    expect(kit).toContain('bg-emerald-950 text-white');
    expect(kit).toContain("textSubtle:  darkMode ? '#a3a3a3'");

    // Public E-Quotation protected from global .dark .bg-white override
    expect(equote).toContain('sp-equote-light');

    // v2.75: tidak ada lagi video layar penuh di balik teks; video tampil di
    // bingkai kertas di hero, jadi teks selalu di atas latar putih polos.
    expect(layout).not.toContain('<AmbientBgVideo');
    expect(contact).not.toContain('bgVideo=');
    expect(staticInfo).not.toContain('bgVideo=');

    // Calculator coverage grid stacks cleanly on mobile
    expect(calc).toContain('grid grid-cols-1 sm:grid-cols-2 gap-3');
  });

  it('Admin Dashboard: fixes sidebar hover white-on-white, dark-on-dark labels, stacking trap, AdminStyles root mount, workspace pills, and SLA age unit', () => {
    const portalCss = read('src/styles/portal-modernization.css');
    const adminPortal = read('components/admin/AdminPortal.tsx');
    const switcher = read('components/admin/AdminWorkspaceSwitcher.tsx');
    const cmd = read('components/admin/workspaces/command/CommandDashboard.tsx');
    const dash = read('components/admin/AdminDashboard.tsx');

    // Light-sidebar hover/active rule excluded from dark-forest Admin sidebar
    expect(portalCss).toContain('.sp-modern-app:not(.sp-admin-root):has(aside)');

    // AdminStyles mounted globally at root; watermark lowered; main z-10 trap removed; header raised to z-30
    expect(adminPortal).toContain('<AdminStyles />');
    expect(adminPortal).toContain('sp-admin-watermark pointer-events-none select-none fixed inset-0 z-[5]');
    // v2.92.0 — rangkanya PortalFrame, sama dengan B2B dan asuransi: bar atas di atas isi
    // (z-index 30), wordmark hijau hutan, dan notifikasi di lembar yang menutup halaman.
    const frame = read('components/shared/meja/PortalFrame.tsx');
    const mejaCss = read('src/styles/meja.css');
    expect(adminPortal).toContain('<PortalFrame');
    expect(adminPortal).toContain('<LembarKabar');
    expect(mejaCss).toMatch(/\.mj-atas \{\s*position: sticky; top: 0; z-index: 30/);
    expect(frame).toContain('<b>Sure<em>Path</em></b>');
    expect(mejaCss).toContain('.mj-rel__logo em { font-style: normal; color: var(--mj-hijau-teks); }');
    // v2.10.3 — ikon garis di dalam menu lama (IconStyleProvider "line")
    expect(adminPortal).toContain('<IconStyleProvider value="line">');

    // Workspace switcher: kontrol segmen, pil aktif hijau hutan dengan teks putih
    expect(switcher).toContain('bg-[#187038]');
    expect(switcher).toContain("active ? 'text-white'");

    // v2.16.0 — ringkasan premi CommandDashboard pindah ke pita hutan (dash-terrace.css):
    // delta tetap lencana tint terang ber-teks gelap (bukan teks putih polos) agar AA di #187038
    expect(cmd).toContain('className="dt-band p-5 sm:p-7"');
    expect(cmd).toContain("bg-[#D9F0C2] text-[#11552A]");

    // Tugas Saya converts ageDays to hours (* 24)
    expect(dash).toContain('task.ageDays ?? 0) * 24');
  });

  it('Operator App: breaks stacking trap, fixes dark-mode icon plates, avatar contrast, status badge bug, and AA CTAs', () => {
    const portalCss = read('src/styles/portal-modernization.css');
    const opPortal = read('components/operator/OperatorPortal.tsx');
    const opDash = read('components/operator/OperatorDashboard.tsx');
    const opProfile = read('components/operator/OperatorProfile.tsx');
    const opOrders = read('components/operator/OperatorOrders.tsx');
    const opLeads = read('components/operator/OperatorContactLeads.tsx');

    // OperatorPortal main no longer traps fixed sheets/lightboxes under PortalHeader/PortalTabBar
    expect(opPortal).not.toContain('<main className="relative z-10');
    expect(opPortal).not.toContain("filter: 'blur(4px)'");

    // Avatar white text protected under Polished White hero CSS; hero CTA upgraded to AA #187038 (hijau logo)
    expect(portalCss).toContain('.text-white:not(.sp-keep-white-text)');
    expect(opProfile).toContain('sp-keep-white-text');
    expect(portalCss).toContain('background-color: #187038 !important;');

    // Dark-mode icon plates & Lihat semua readable in dark mode
    expect(opDash).not.toContain('dark:bg-ds-admin-lime-tint text-emerald-700 dark:text-ds-admin-forest');
    expect(opDash).toContain('dark:bg-emerald-950/60');
    expect(opDash).toContain('text-emerald-700 dark:text-emerald-400');

    // Order detail sheet uses semantic getStatusMeta instead of hardcoded green badge
    expect(opOrders).toContain('const meta = getStatusMeta(selectedOrder.status);');
    expect(opOrders).toContain('bg-emerald-700 hover:bg-emerald-800 text-white');
    expect(opLeads).toContain('bg-emerald-700 hover:bg-emerald-800 text-white');
  });

  it('Customer App: fixes dark-green-on-dark-green hero count, OnboardingFlow dark collision, PromoBanner overlap, desktop width, and loading skeletons', () => {
    const customerRoute = read('src/app/routes/customer.tsx');
    const customerPortal = read('components/customer/CustomerPortal.tsx');
    const onboarding = read('components/OnboardingFlow.tsx');
    const sheet = read('components/customer/OrderDetailSheet.tsx');
    const tabBar = read('components/shared/PortalTabBar.tsx');
    const referral = read('components/ui/ReferralCard.tsx');

    // PromoBanner moved inside CustomerPortal main so it never covers PortalHeader
    expect(customerRoute).not.toContain('<PromoBanner />');
    expect(customerPortal).toContain('<PromoBanner />');

    // History hero Active count uses bright emerald on dark emerald + initial skeleton
    expect(customerPortal).toContain('text-ds-green-on-dark');
    expect(customerPortal).toContain('<SkeletonList rows={2} />');
    expect(customerPortal).toContain('max-w-2xl mx-auto');
    expect(customerPortal).not.toContain('className="sp-modern-app space-y-6 pb-32"');

    // OnboardingFlow isolates polished-white arrows/cards from .dark .sp-modern-app
    expect(onboarding).toContain('sp-keep-white');

    // OrderDetailSheet uses text-ds-on-green checkmarks and env(safe-area-inset-bottom)
    expect(sheet).toContain('text-ds-on-green');
    expect(sheet).toContain('env(safe-area-inset-bottom, 0px)');

    // PortalTabBar constrained on desktop & flexible on narrow mobile
    expect(tabBar).toContain('max-w-xl mx-auto');
    expect(tabBar).toContain('flex-1 min-w-0');

    // ReferralCard WhatsApp CTA passes WCAG AA (6.5:1) using ds-* tokens
    expect(referral).toContain('bg-ds-whatsapp text-ds-on-green');
  });

  it('B2B App: fixes dark-mode ghost/hover contrast, mobile accordion trap, table mask clipping, emerald cohesion, and never touches B2BLogin', () => {
    const portalCss = read('src/styles/portal-modernization.css');
    const b2bCraft = read('src/styles/b2b-craft.css');
    const b2bUi = read('components/b2b/dashboard/ui.tsx');
    const b2bPortal = read('components/b2b/B2BPortal.tsx');
    const b2bWaCrm = read('components/b2b/B2BWaCrm.tsx');
    const b2bAnalytics = read('components/b2b/B2BAnalytics.tsx');

    // Comprehensive dark-mode B2B coverage (.bg-white/75, hover:bg-white, etc.) & tr/g hover exclusion
    expect(portalCss).toContain('.bg-white\\/75');
    expect(portalCss).toContain('.hover\\:bg-white:hover');
    expect(portalCss).toContain(':not(tr):not(g)');

    // Emerald unified accent + sRGB dark fallback + colocated b2b-shimmer keyframes
    expect(b2bCraft).toContain('--b2b-accent: #187038;');
    expect(b2bCraft).toContain('@keyframes b2b-shimmer');

    // Mobile accordion opens parent group without auto-navigating & closing drawer
    expect(b2bUi).not.toContain('if (!open && item.children[0]) onSelect(item.children[0].id);');
    expect(b2bUi).toContain('aria-modal="true"');
    expect(b2bUi).toContain('#187038 0%, #2B8040 100%');

    // PageTransition no longer uses blur layer hazard; B2BAnalytics receives loading prop
    expect(b2bPortal).not.toContain("filter: 'blur(3px)'");
    expect(b2bPortal).toContain('loading={initialLoading}');
    expect(b2bAnalytics).toContain('<Kerangka angka');

    // WA CRM desktop container + 11px typography floor
    expect(b2bWaCrm).toContain('max-w-7xl mx-auto');
    expect(b2bWaCrm).not.toContain('text-[10px]');
  });
});
