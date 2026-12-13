// @vitest-environment node
import { createHash, createHmac, createVerify, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CHECKOUT_PATH,
  accountNameMatches,
  buildCheckoutBody,
  classifySnap,
  createCheckout,
  dokuPhone,
  isCheckoutExpired,
  loadKirimDokuConfig,
  makeInvoiceNumber,
  nonSnapSignature,
  parseDokuEnv,
  parseNotification,
  pemToPkcs8,
  snapTokenSignature,
  snapTransactionSignature,
  verifyNotification,
} from '../../supabase/functions/_shared/doku';

// v2.29.0: payments and payouts move from Xendit to DOKU. These tests pin the
// signatures to DOKU's published formulas, computed independently here with
// node:crypto, so a refactor cannot drift from the contract unnoticed.

const SECRET = 'test-secret-key';
const CLIENT = 'BRN-0001-TEST';

function expectedNonSnap(requestId: string, ts: string, target: string, body: string) {
  const digest = createHash('sha256').update(body).digest('base64');
  const component = `Client-Id:${CLIENT}\nRequest-Id:${requestId}\nRequest-Timestamp:${ts}\nRequest-Target:${target}\nDigest:${digest}`;
  return `HMACSHA256=${createHmac('sha256', SECRET).update(component).digest('base64')}`;
}

describe('DOKU Checkout and notifications (non-SNAP)', () => {
  const body = JSON.stringify({ order: { invoice_number: 'SP-1', amount: 150000 }, transaction: { status: 'SUCCESS' } });

  it('signs exactly as DOKU documents', async () => {
    const sig = await nonSnapSignature({
      clientId: CLIENT, requestId: 'req-1', timestamp: '2026-12-13T05:00:00Z', target: CHECKOUT_PATH, body, secretKey: SECRET,
    });
    expect(sig).toBe(expectedNonSnap('req-1', '2026-12-13T05:00:00Z', CHECKOUT_PATH, body));
  });

  it('accepts an authentic notification on either candidate path', async () => {
    const headers = { clientId: CLIENT, requestId: 'n-1', timestamp: '2026-12-13T05:00:00Z', signature: expectedNonSnap('n-1', '2026-12-13T05:00:00Z', '/doku-webhook', body) };
    const cfg = { clientId: CLIENT, secretKey: SECRET };
    expect(await verifyNotification(headers, body, ['/functions/v1/doku-webhook', '/doku-webhook'], cfg)).toBe(true);
  });

  it('rejects a changed body, another client id, a missing signature or missing keys', async () => {
    const good = { clientId: CLIENT, requestId: 'n-1', timestamp: 'T', signature: expectedNonSnap('n-1', 'T', '/p', body) };
    const cfg = { clientId: CLIENT, secretKey: SECRET };
    expect(await verifyNotification(good, body.replace('150000', '1000'), ['/p'], cfg)).toBe(false);
    expect(await verifyNotification({ ...good, clientId: 'OTHER' }, body, ['/p'], cfg)).toBe(false);
    expect(await verifyNotification({ ...good, signature: '' }, body, ['/p'], cfg)).toBe(false);
    expect(await verifyNotification(good, body, ['/p'], { clientId: CLIENT, secretKey: '' })).toBe(false);
  });

  it('settles only on SUCCESS and reads the amount and invoice number', () => {
    const paid = parseNotification({
      order: { invoice_number: 'SP-ORD1-ABC', amount: 250000 },
      transaction: { status: 'SUCCESS', date: '2026-12-13T05:10:00Z' },
      channel: { id: 'VIRTUAL_ACCOUNT_BCA' },
    });
    expect(paid).toEqual({ invoiceNumber: 'SP-ORD1-ABC', outcome: 'PAID', amount: 250000, channel: 'VIRTUAL_ACCOUNT_BCA', paidAt: '2026-12-13T05:10:00.000Z' });
    expect(parseNotification({ order: { invoice_number: 'X' }, transaction: { status: 'FAILED' } }).outcome).toBe('IGNORE');
    expect(Number.isNaN(parseNotification({ transaction: { status: 'SUCCESS' } }).amount)).toBe(true);
    expect(parseNotification(null).invoiceNumber).toBeNull();
  });

  it('makes invoice numbers DOKU accepts with card payments on', () => {
    for (const ref of ['ORD-2026-000123', 'B2B-BATCH-20261213-0007-LONGER-THAN-USUAL', 'a/b c']) {
      const n = makeInvoiceNumber('SP', ref, 1765600000000);
      expect(n.length).toBeLessThanOrEqual(30);
      expect(n).toMatch(/^[A-Z0-9-]+$/);
    }
    expect(makeInvoiceNumber('SP', 'ORD-1', 1)).not.toBe(makeInvoiceNumber('SP', 'ORD-1', 2));
  });

  it('formats Indonesian phone numbers as 62…', () => {
    expect(dokuPhone('0812-3456-7890')).toBe('6281234567890');
    expect(dokuPhone('+62 812 3456')).toBe('628123456');
    expect(dokuPhone('81234')).toBe('6281234');
    expect(dokuPhone('')).toBeUndefined();
    expect(dokuPhone('12345')).toBeUndefined();
  });

  it('builds a checkout body without email and with our notification URL', () => {
    const b = buildCheckoutBody({
      invoiceNumber: 'SP-1', amount: 150000.4, itemName: 'Premi <Mobil>',
      callbackUrl: 'https://myinsurepath.com/payment/success?order=1',
      notificationUrl: 'https://x.supabase.co/functions/v1/doku-webhook',
      customer: { name: 'Budi', phone: '62812' },
    }) as any;
    expect(b.order.amount).toBe(150000);
    expect(b.order.line_items[0]).toEqual({ name: 'Premi Mobil', price: 150000, quantity: 1 });
    expect(b.additional_info.override_notification_url).toBe('https://x.supabase.co/functions/v1/doku-webhook');
    expect(b.payment.payment_due_date).toBe(1440);
    expect(JSON.stringify(b)).not.toContain('email');
  });

  it('calls Checkout with signed headers and returns the payment page', async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const fakeFetch = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ response: { payment: { url: 'https://checkout.doku.com/x', token_id: 'tok' }, order: { session_id: 's1' } } }), { status: 200 });
    }) as unknown as typeof fetch;
    const res = await createCheckout({ clientId: CLIENT, secretKey: SECRET, env: 'sandbox' }, {
      invoiceNumber: 'SP-1', amount: 1000, itemName: 'Premi', callbackUrl: 'https://a/b', notificationUrl: 'https://c/d',
    }, fakeFetch);
    expect(res).toEqual({ url: 'https://checkout.doku.com/x', tokenId: 'tok', sessionId: 's1' });
    expect(seen!.url).toBe('https://api-sandbox.doku.com/checkout/v1/payment');
    const h = seen!.init.headers as Record<string, string>;
    expect(h.Signature).toBe(expectedNonSnap(h['Request-Id'], h['Request-Timestamp'], CHECKOUT_PATH, String(seen!.init.body)));
    expect(h['Request-Timestamp']).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  });

  it('refuses a reply with no https payment page', async () => {
    const fakeFetch = (async () => new Response(JSON.stringify({ response: {} }), { status: 200 })) as unknown as typeof fetch;
    await expect(createCheckout({ clientId: CLIENT, secretKey: SECRET, env: 'production' }, {
      invoiceNumber: 'SP-1', amount: 1000, itemName: 'P', callbackUrl: 'https://a', notificationUrl: 'https://b',
    }, fakeFetch)).rejects.toThrow(/no payment URL/);
  });

  it('knows when a stored DOKU link has expired, and leaves Xendit rows alone', () => {
    const now = Date.parse('2026-12-14T00:00:00Z');
    expect(isCheckoutExpired({ provider: 'DOKU', expires_at: '2026-12-13T23:50:00Z' }, now)).toBe(true);
    expect(isCheckoutExpired({ provider: 'DOKU', expires_at: '2026-12-14T06:00:00Z' }, now)).toBe(false);
    expect(isCheckoutExpired({ external_id: 'x' }, now)).toBe(false);
    expect(isCheckoutExpired(null, now)).toBe(false);
  });

  it('uses the sandbox only when DOKU_ENV says so', () => {
    expect(parseDokuEnv('sandbox')).toBe('sandbox');
    expect(parseDokuEnv(' Sandbox ')).toBe('sandbox');
    expect(parseDokuEnv('')).toBe('production');
    expect(parseDokuEnv('prod')).toBe('production');
  });
});

describe('Kirim DOKU (SNAP)', () => {
  it('signs transactions with HMAC-SHA512 over method, path, token, body hash and time', async () => {
    const body = JSON.stringify({ a: 1 });
    const sig = await snapTransactionSignature(SECRET, '/snap/v1.1/emoney/transfer-bank', 'tok', body, '2026-12-13T05:00:00Z');
    const hash = createHash('sha256').update(body).digest('hex').toLowerCase();
    const expected = createHmac('sha512', SECRET).update(`POST:/snap/v1.1/emoney/transfer-bank:tok:${hash}:2026-12-13T05:00:00Z`).digest('base64');
    expect(sig).toBe(expected);
  });

  it('signs the token request with RSA SHA-256, from a PKCS#8 or PKCS#1 key', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pkcs8 = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const pkcs1 = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();
    for (const pem of [pkcs8, pkcs1, pkcs8.replace(/\n/g, '\\n')]) {
      const sig = await snapTokenSignature(pem, CLIENT, '2026-12-13T05:00:00Z');
      const ok = createVerify('RSA-SHA256').update(`${CLIENT}|2026-12-13T05:00:00Z`).verify(publicKey, sig, 'base64');
      expect(ok).toBe(true);
    }
  });

  it('refuses a passphrase-protected key with a clear message', () => {
    expect(() => pemToPkcs8('-----BEGIN ENCRYPTED PRIVATE KEY-----\nAAAA\n-----END ENCRYPTED PRIVATE KEY-----')).toThrow(/passphrase/);
  });

  it('classifies SNAP replies so an unclear outcome is never treated as a rejection', () => {
    expect(classifySnap({ httpStatus: 200, responseCode: '2004300' })).toBe('SUCCESS');
    expect(classifySnap({ httpStatus: 202, responseCode: '2024300' })).toBe('PENDING');
    expect(classifySnap({ httpStatus: 404, responseCode: '4044311' })).toBe('REJECTED');
    expect(classifySnap({ httpStatus: 400, responseCode: '' })).toBe('REJECTED');
    expect(classifySnap({ httpStatus: 500, responseCode: '5004300' })).toBe('UNKNOWN');
    expect(classifySnap({ httpStatus: 504, responseCode: '' })).toBe('UNKNOWN');
    expect(classifySnap({ httpStatus: 429, responseCode: '4294300' })).toBe('UNKNOWN');
  });

  it('matches bank account names the way banks print them', () => {
    expect(accountNameMatches('Budi Santoso', 'BUDI SANTOSO')).toBe(true);
    expect(accountNameMatches('Budi Santoso Wijaya', 'BUDI SANTOSO WIJ')).toBe(true);
    expect(accountNameMatches('Ir. Budi Santoso', 'BUDI SANTOSO')).toBe(true);
    expect(accountNameMatches('Budi Santoso', 'SITI AMINAH')).toBe(false);
    expect(accountNameMatches('Budi', '')).toBe(false);
  });

  it('lists the payout keys that are still missing, without values', async () => {
    const read = async (n: string) => (n === 'DOKU_CLIENT_ID' || n === 'DOKU_SECRET_KEY' ? 'x' : '');
    const { cfg, missing } = await loadKirimDokuConfig(read);
    expect(cfg).toBeNull();
    expect(missing).toEqual(['KIRIMDOKU_PRIVATE_KEY', 'KIRIMDOKU_CUSTOMER_NUMBER', 'KIRIMDOKU_SENDER_NAME', 'KIRIMDOKU_SENDER_ID_NUMBER']);
  });
});

describe('DOKU wiring', () => {
  const root = process.cwd();
  const read = (p: string) => readFileSync(join(root, p), 'utf8');

  it('the app creates payment links and payouts through DOKU', () => {
    expect(read('services/paymentService.ts')).toContain("PAYMENT_LINK_FUNCTION = 'create-doku-invoice'");
    expect(read('services/wallet.ts')).toContain("DISBURSE_FUNCTION = 'doku-disburse'");
  });

  it('the payout checks keys and the wallet ledger before claiming, and the account before sending', () => {
    const src = read('supabase/functions/doku-disburse/index.ts');
    const claim = src.indexOf("status: 'PROCESSING'");
    expect(src.indexOf('loadKirimDokuConfig(')).toBeLessThan(claim);
    expect(src.indexOf('checkWithdrawalLedger(')).toBeLessThan(claim);
    expect(src.indexOf('KD_INQUIRY_PATH, {')).toBeLessThan(src.indexOf('KD_TRANSFER_PATH, {'));
    expect(src.indexOf('accountNameMatches(')).toBeLessThan(src.indexOf('KD_TRANSFER_PATH, {'));
  });

  it('the notification is verified before anything is read or written', () => {
    const src = read('supabase/functions/doku-webhook/index.ts');
    expect(src.indexOf('verifyNotification(')).toBeLessThan(src.indexOf('JSON.parse(rawBody)'));
    expect(src.indexOf('verifyNotification(')).toBeLessThan(src.indexOf(".from('sp_payments')"));
    expect(src).toContain("note.outcome !== 'PAID'");
  });

  it('a payment link is never handed out when it could not be recorded', () => {
    const src = read('supabase/functions/create-doku-invoice/index.ts');
    expect(src).toMatch(/if \(dbErr\) \{[\s\S]*?return json\(CORS, \{ error: 'Could not record the invoice/);
  });
});
