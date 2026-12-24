// Tagihan online untuk satu order. Gateway yang dipakai ditentukan sakelar
// server (PAYMENT_PROVIDER), bukan nama fungsi. Mati = 503
// PAYMENT_NOT_AVAILABLE. Aturan: _shared/payments/, docs/PAYMENT_READINESS.md.
import { serveOrderBill } from '../_shared/payments/endpoint.ts';

serveOrderBill('create-doku-invoice');
