// Alamat lama yang masih dipanggil aplikasi versi sebelumnya. Isinya sama
// dengan create-doku-invoice: gateway yang dipakai ditentukan sakelar server
// (PAYMENT_PROVIDER), bukan nama fungsi. Mati = 503 PAYMENT_NOT_AVAILABLE.
import { serveOrderBill } from '../_shared/payments/endpoint.ts';

serveOrderBill('create-xendit-invoice');
