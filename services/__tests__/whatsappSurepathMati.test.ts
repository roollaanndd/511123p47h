// WhatsApp SurePath dimatikan dari satu saklar sampai ada nomor resmi (v2.108.1).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUREPATH_WHATSAPP_ON, surepathWhatsAppUrl } from '../../constants';

const baca = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

describe('saklar WhatsApp SurePath', () => {
  it('mati, dan pembuat tautannya tidak memberi tautan', () => {
    expect(SUREPATH_WHATSAPP_ON).toBe(false);
    expect(surepathWhatsAppUrl('Halo')).toBeNull();
  });

  it('tidak ada tautan wa.me ke nomor SurePath yang ditulis langsung di layar', () => {
    const berkas = [
      'src/pages/site/SiteLayout.tsx', 'src/pages/ContactPage.tsx', 'src/pages/CompanyPage.tsx', 'src/pages/ProductInfoPage.tsx',
      'src/pages/PremiumCalculatorPage.tsx', 'components/customer/CustomerPortalClosed.tsx',
      'components/b2b/meja/MenuB2B.tsx', 'components/shared/PathyChat.tsx', 'components/ui/FloatingWhatsApp.tsx',
    ];
    for (const f of berkas) expect(baca(f), f).not.toMatch(/SUREPATH_WHATSAPP\b(?!_)/);
  });

  it('nomor WhatsApp tidak tertulis di berkas untuk mesin pencari AI', () => {
    expect(baca('public/llms.txt')).not.toMatch(/WhatsApp/i);
  });
});
