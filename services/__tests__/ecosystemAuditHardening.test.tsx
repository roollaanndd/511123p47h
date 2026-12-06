import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { Language } from '../../types';
import TermsModal from '../../components/TermsModal';
import { OFFICIAL_INSURER_LOGOS, resolveOfficialInsurerLogo } from '../insurerLogoPresets';
import { upsertWacrmContact } from '../wacrmService';

const ROOT = process.cwd();
const readRepo = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('SurePath Ecosystem Audit & Security Hardening', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('prevents unauthenticated wacrm_webhook_event spoofing in data-gateway & wacrm-webhook', () => {
    const gatewayIdx = readRepo('supabase/functions/data-gateway/index.ts');
    const publicMatch = gatewayIdx.match(/const PUBLIC_ACTIONS = new Set\(\[([^\]]+)\]\)/);
    expect(publicMatch).toBeTruthy();
    expect(publicMatch![1]).not.toContain('wacrm_webhook_event');

    expect(gatewayIdx).toContain("const INTERNAL_SERVICE_ACTIONS = new Set(['wacrm_webhook_event'])");
    expect(gatewayIdx).toContain('timingSafeEqualStr(token, SERVICE_KEY)');

    const miscSrc = readRepo('supabase/functions/data-gateway/actions/misc.ts');
    const webhookBlock = miscSrc.slice(miscSrc.indexOf("case 'wacrm_webhook_event':"));
    expect(webhookBlock).toContain("if (caller.role !== 'SERVICE_ROLE')");

    const webhookFn = readRepo('supabase/functions/wacrm-webhook/index.ts');
    expect(webhookFn).toContain('timingSafeEqualStr');
    expect(webhookFn).not.toContain('crypto.timingSafeEqual');
    expect(webhookFn).toContain('Authorization: `Bearer ${SERVICE_KEY}`');
  });

  it('never exposes VITE_WACRM_API_KEY in browser code or env template and fails closed', async () => {
    const wacrmSrc = readRepo('services/wacrmService.ts');
    const envExample = readRepo('.env.wacrm.example');
    expect(wacrmSrc).not.toContain('VITE_WACRM_API_KEY');
    expect(envExample).not.toContain('VITE_WACRM_API_KEY');

    const res = await upsertWacrmContact({ phone: '+6281234567890', name: 'Test Fleet' });
    expect(res.contact).toBeNull();
    expect(res.error).toContain('WACRM_API_KEY');
  });

  it('fixes agent withdrawal T&C gate both client-side (real user.id) and server-side', () => {
    const walletClient = readRepo('services/wallet.ts');
    expect(walletClient).not.toContain('isTcCachedLocally(params.account_holder_name)');
    expect(walletClient).not.toContain('getUserTcStatus(params.account_holder_name)');
    expect(walletClient).toContain('isTcCachedLocally(user.id)');
    expect(walletClient).toContain('getUserTcStatus(user.id)');

    const walletServer = readRepo('supabase/functions/data-gateway/actions/wallet.ts');
    const wdBlock = walletServer.slice(walletServer.indexOf("case 'agent_request_withdrawal':"));
    expect(wdBlock).toContain('caller.spUser.tc_accepted === true');
    expect(wdBlock).toContain("from('sp_tnc_records')");
  });

  it('TermsModal renders safely without dangerouslySetInnerHTML/Xendit typos and invokes onDone on accept', async () => {
    const termsSrc = readRepo('components/TermsModal.tsx');
    expect(termsSrc).not.toContain('dangerouslySetInnerHTML');
    expect(termsSrc).not.toContain('Xendit');
    expect(termsSrc).not.toContain('sahukah');

    const onAccept = vi.fn().mockResolvedValue('SP-TNC-TEST');
    const onDone = vi.fn();

    render(<TermsModal onAccept={onAccept} onDone={onDone} lang={Language.ID} />);

    const acceptBtn = screen.getByRole('button', { name: /Setuju & Lanjutkan/i });
    expect((acceptBtn as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('checkbox'));
    expect((acceptBtn as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(acceptBtn);
    await waitFor(() => {
      expect(onAccept).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledTimes(1);
    });
  });

  it('bundles all 6 valid high-res PNG official insurer logos and maps known codes strictly', () => {
    expect(OFFICIAL_INSURER_LOGOS).toHaveLength(6);

    for (const preset of OFFICIAL_INSURER_LOGOS) {
      const absPath = path.join(ROOT, 'public', preset.path.replace(/^\//, ''));
      expect(fs.existsSync(absPath)).toBe(true);
      const buf = fs.readFileSync(absPath);
      // Valid PNG magic header: 89 50 4E 47 0D 0A 1A 0A
      expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(buf.length).toBeGreaterThan(10_000);
    }

    expect(resolveOfficialInsurerLogo('ZAI')?.path).toBe('/insurer-logos/zurich.png');
    expect(resolveOfficialInsurerLogo('TUGU')?.path).toBe('/insurer-logos/tugu.png');
    expect(resolveOfficialInsurerLogo('sompo')?.path).toBe('/insurer-logos/sompo.png');
    expect(resolveOfficialInsurerLogo('sinarmas')?.path).toBe('/insurer-logos/sinarmas.png');
    expect(resolveOfficialInsurerLogo('intra')?.path).toBe('/insurer-logos/intra.png');
    expect(resolveOfficialInsurerLogo('ASURANSI_ASTRA')?.path).toBe('/insurer-logos/astra.png');

    // Unknown/test codes must NOT be silently matched to a wrong insurer brand
    expect(resolveOfficialInsurerLogo('TUG', 'Custom Test')).toBeNull();
    expect(resolveOfficialInsurerLogo('UNKNOWN')).toBeNull();
  });

  it('vercel.json CSP no longer allows obsolete openrouter.ai connect-src', () => {
    const vercelCfg = readRepo('vercel.json');
    expect(vercelCfg).not.toContain('openrouter.ai');
  });
});
