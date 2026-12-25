// b2bSecurityAndFlow.test.tsx — security & flow regression suite for B2B portal.
//
// Covers:
//   1. Client-side security utilities (safeExternalUrl, sanitizeCsvCell,
//      validateBulkUploadFile, getLoginCooldownRemaining).
//   2. Server-side data-gateway hardening contracts in actions/b2bBulk.ts
//      (source_file_path cross-tenant isolation, activity log PII/IP scrubbing,
//      tenor/value bounds, Supabase storage URL check, rate limiting, and
//      expired quote rejection).
//   3. Beranda B2B (Meja kerja): giliran klien dihitung dan berkasnya terbuka di tempat.
//   4. Fleet Calendar CSV formula-injection neutralization.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  safeExternalUrl,
  sanitizeCsvCell,
  validateBulkUploadFile,
  getLoginCooldownRemaining,
  B2B_BULK_MAX_BYTES,
  B2B_LOGIN_MAX_ATTEMPTS,
} from '../b2bSecurity';
import { fleetCsv } from '../../components/b2b/B2BFleetCalendar';
import B2BDashboard from '../../components/b2b/B2BDashboard';
import { Language } from '../../types';
import { susunBerkasB2B } from '../berkas';
import type { SpB2BBatch } from '../supabaseService';
import type { RenewalCandidate } from '../renewalEngine';

const B2B_GATEWAY = readFileSync(
  join(process.cwd(), 'supabase/functions/data-gateway/actions/b2bBulk.ts'),
  'utf8',
);

function caseBlock(source: string, action: string): string {
  const start = source.indexOf(`case '${action}'`);
  expect(start, `case '${action}' not found`).toBeGreaterThanOrEqual(0);
  const rest = source.slice(start + 1);
  const next = rest.indexOf("case '");
  return next === -1 ? rest : rest.slice(0, next);
}

describe('b2bSecurity — client-side guards', () => {
  it('safeExternalUrl accepts https and localhost dev URLs, rejects unsafe schemes and paths', () => {
    expect(safeExternalUrl('https://checkout.doku.com/pay/123')).toBe('https://checkout.doku.com/pay/123');
    expect(safeExternalUrl('http://localhost:3000/test')).toBe('http://localhost:3000/test');
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeExternalUrl('vbscript:msgbox(1)')).toBeNull();
    expect(safeExternalUrl('http://evil.example/invoice')).toBeNull();
    expect(safeExternalUrl('//evil.example/invoice')).toBeNull();
    expect(safeExternalUrl('batch-123/master-policy.pdf')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });

  it('sanitizeCsvCell neutralizes spreadsheet formula prefixes (CWE-1236) and preserves quotes', () => {
    expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@SUM(A1:A5)')).toBe("'@SUM(A1:A5)");
    expect(sanitizeCsvCell('\t=HYPERLINK("http://evil")')).toMatch(/^"'\t/);
    expect(sanitizeCsvCell('POL-1')).toBe('POL-1');
    expect(sanitizeCsvCell('Alat Berat "EX-200"', true)).toBe('"Alat Berat ""EX-200"""');
  });

  it('validateBulkUploadFile blocks unsupported extensions, empty files, and oversized files', () => {
    expect(validateBulkUploadFile({ name: 'fleet.xlsx', size: 1024 })).toEqual({ ok: true });
    expect(validateBulkUploadFile({ name: 'fleet.CSV', size: 512 })).toEqual({ ok: true });
    expect(validateBulkUploadFile({ name: 'malware.exe', size: 1024 }).ok).toBe(false);
    expect(validateBulkUploadFile({ name: 'empty.xlsx', size: 0 }).ok).toBe(false);
    expect(validateBulkUploadFile({ name: 'huge.xlsx', size: B2B_BULK_MAX_BYTES + 1 }).ok).toBe(false);
  });

  it('getLoginCooldownRemaining activates after max failed attempts and expires cleanly', () => {
    const now = 1_700_000_000_000;
    expect(getLoginCooldownRemaining(B2B_LOGIN_MAX_ATTEMPTS - 1, now - 1000, now)).toBe(0);
    expect(getLoginCooldownRemaining(B2B_LOGIN_MAX_ATTEMPTS, now - 5000, now)).toBe(25_000);
    expect(getLoginCooldownRemaining(B2B_LOGIN_MAX_ATTEMPTS, now - 31_000, now)).toBe(0);
  });
});

describe('b2bBulk.ts — server-side security hardening contracts', () => {
  it('b2b_bulk_create_batch restricts source_file_path to caller client folder and rejects traversal', () => {
    const block = caseBlock(B2B_GATEWAY, 'b2b_bulk_create_batch');
    expect(block).toContain("sourceFilePathRaw.includes('..')");
    expect(block).toContain("sourceFilePathRaw.startsWith(`${clientId}/bulk-source/`)");
  });

  it('validateItem enforces tenorMonths bounds and validates vehicle photo URL host', () => {
    const fnStart = B2B_GATEWAY.indexOf('function validateItem');
    const fnEnd = B2B_GATEWAY.indexOf('export async function handleB2BBulkAction');
    const fn = B2B_GATEWAY.slice(fnStart, fnEnd);
    expect(fn).toContain('MULTI_YEAR_MAX_TENOR_MONTHS');
    expect(fn).toContain('tenorMonths < 1');
    expect(fn).toContain('isAllowedStoragePhotoUrl');
  });

  it('b2b_my_activity_log scrubs internal ip, user_agent, detail, and staff actor_email', () => {
    const block = caseBlock(B2B_GATEWAY, 'b2b_my_activity_log');
    expect(block).not.toContain(".select('*')");
    expect(block).toContain("actor_role === 'B2B_CLIENT'");
  });

  it('b2b_decide_quote enforces rate limit and blocks accepting expired quotes', () => {
    const block = caseBlock(B2B_GATEWAY, 'b2b_decide_quote');
    expect(block).toContain('ctx.checkRateLimit');
    expect(block).toContain('valid_until');
    expect(block).toContain('logB2BActivity');
  });

  it('b2b_bulk_cancel_batch enforces per-client rate limit', () => {
    const block = caseBlock(B2B_GATEWAY, 'b2b_bulk_cancel_batch');
    expect(block).toContain('ctx.checkRateLimit');
  });
});

describe('B2BFleetCalendar — CSV formula injection guard', () => {
  it('neutralizes malicious formula prefixes in policy number and product name', () => {
    const evil: RenewalCandidate = {
      orderId: 'o1',
      orderNumber: 'ORD-1',
      policyNumber: '=HYPERLINK("https://evil.example","Click")',
      productName: '+CMD|calc',
      endDate: '2026-12-15',
      daysLeft: 10,
      tier: 'CRITICAL',
    };
    const csv = fleetCsv([evil]);
    const row = csv.split('\n')[1];
    expect(row).toContain("'=HYPERLINK");
    expect(row).toContain("'+CMD|calc");
  });
});

describe('B2BDashboard: Meja kerja', () => {
  it('batch yang belum dibayar menunggu klien dan terbuka di tempat, bukan di daftar lain', () => {
    const batch = {
      id: '00000000-0000-4000-8000-0000000000b1',
      batch_number: 'SPB2B-2026-001',
      client_id: 'c-1',
      company_name: 'PT Armada Nusantara',
      product_type: 'FLEET_MV',
      source_file_name: 'fleet.xlsx',
      source_file_path: null,
      source_file_size: null,
      source_file_mime: null,
      item_count: 12,
      total_premium_gross: 15_000_000,
      total_discount: 1_500_000,
      total_premium_net: 13_500_000,
      total_admin_fee: 300_000,
      total_amount: 13_800_000,
      status: 'INVOICED',
      insurer_id: null,
      insurer_name: null,
      master_policy_number: null,
      master_policy_document_url: null,
      notes: null,
      created_at: '2026-11-15T08:00:00Z',
      updated_at: '2026-11-15T08:00:00Z',
      issued_at: null,
    } as unknown as SpB2BBatch;
    const berkas = susunBerkasB2B({ batches: [batch], submissions: [], quotes: [], dokumen: [], notifikasi: [] }, 'b2b');
    const onBuka = vi.fn();
    render(
      <B2BDashboard
        client={{ id: 'c-1', company_name: 'PT Armada Nusantara' }}
        berkas={berkas} bulkBatches={[batch]} notifikasi={[]} buka={null} onBuka={onBuka} onNavigate={vi.fn()} onRefresh={vi.fn()}
        lang={Language.ID}
      />,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/1 hal menunggu Anda/);
    fireEvent.click(screen.getAllByText(/SPB2B-2026-001/)[0]);
    expect(onBuka).toHaveBeenCalledWith(`batch-${batch.id}`);
  });
});
