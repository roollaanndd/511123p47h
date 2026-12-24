// Notifikasi Xendit (server ke server; verify_jwt = false). Keaslian diperiksa
// adapter. 503 selama Xendit belum terdaftar di _shared/payments/registry.ts.
// Fungsi ini TIDAK mengkredit komisi; lihat _shared/payments/apply.ts.
import { serveProviderWebhook } from '../_shared/payments/endpoint.ts';

serveProviderWebhook('xendit');
