import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle, Clock, Info, Loader2, MessageCircle } from 'lucide-react';
import SuccessBurst from './shared/SuccessBurst';
import { Button } from './ui/Button';
import { callGateway, supabase } from '../services/supabaseService';
import { SUREPATH_WHATSAPP } from '../constants';

// Halaman kembali dari pembayaran (/payment/success dan /payment/failed).
//
// Alamatnya bukan bukti apa pun: siapa saja bisa membukanya, dan penyedia
// pembayaran mengarahkan ke sini sebelum uangnya pasti masuk. Maka halaman ini
// hanya menulis "sudah kami terima" bila server menyatakan PAID.

interface Props {
  status: 'success' | 'failed';
}

type View =
  | 'checking'
  | 'paid'
  | 'unpaid'
  /** Belum masuk akun, mis. datang dari tautan SPPA: server tidak bisa ditanya. */
  | 'signed-out'
  /** Tidak ada nomor pesanan, pesanan bukan milik akun ini, atau server gagal. */
  | 'unknown';

const MAX_CHECKS = 6;
const CHECK_INTERVAL_MS = 3000;

interface OrderRow { id: string; order_number?: string | null; status?: string | null; payment_status?: string | null }
interface PaymentRow { order_id?: string | null; status?: string | null }

const isPaid = (v: unknown) => String(v ?? '').toUpperCase() === 'PAID';

async function checkOnce(orderRef: string): Promise<{ view: Exclude<View, 'checking' | 'signed-out'>; order?: OrderRow }> {
  const { data, error } = await callGateway('get_my_orders');
  if (error) return { view: 'unknown' };
  const order = ((data ?? []) as OrderRow[]).find(o => o.id === orderRef || o.order_number === orderRef);
  if (!order) return { view: 'unknown' };
  if (isPaid(order.payment_status)) return { view: 'paid', order };
  const payments = await callGateway('get_my_payments', { order_ids: [order.id] });
  const paid = !payments.error
    && ((payments.data ?? []) as PaymentRow[]).some(p => p.order_id === order.id && isPaid(p.status));
  return { view: paid ? 'paid' : 'unpaid', order };
}

const PaymentRedirect: React.FC<Props> = ({ status }) => {
  const orderRef = new URLSearchParams(window.location.search).get('order') ?? '';
  const [view, setView] = useState<View>(orderRef ? 'checking' : 'unknown');
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [rechecking, setRechecking] = useState(false);
  const [burstDone, setBurstDone] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    if (!orderRef) return () => { alive.current = false; };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    const run = async () => {
      attempts += 1;
      let next: Awaited<ReturnType<typeof checkOnce>> = { view: 'unknown' };
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          if (alive.current) setView('signed-out');
          return;
        }
        next = await checkOnce(orderRef);
      } catch { /* jaringan putus: dicoba lagi di bawah */ }
      if (!alive.current) return;
      if (next.order) setOrder(next.order);
      // Kabar dari bank bisa datang beberapa detik setelah halaman ini terbuka.
      if (next.view === 'paid' || attempts >= MAX_CHECKS) { setView(next.view); return; }
      timer = setTimeout(run, CHECK_INTERVAL_MS);
    };

    void run();
    return () => { alive.current = false; if (timer) clearTimeout(timer); };
  }, [orderRef]);

  const recheck = useCallback(async () => {
    setRechecking(true);
    try {
      const next = await checkOnce(orderRef);
      if (!alive.current) return;
      if (next.order) setOrder(next.order);
      setView(next.view);
    } catch {
      if (alive.current) setView('unknown');
    } finally {
      if (alive.current) setRechecking(false);
    }
  }, [orderRef]);

  const orderLabel = order?.order_number ?? orderRef;

  if (view === 'checking') {
    return (
      <main className="min-h-[100dvh] bg-white dark:bg-neutral-950 flex flex-col items-center justify-center px-6">
        <div className="w-full max-w-sm text-center" role="status" aria-live="polite">
          <Loader2 className="mx-auto mb-5 h-10 w-10 animate-spin motion-reduce:animate-none text-ds-green" aria-hidden />
          <h1 className="text-xl font-bold text-neutral-900 dark:text-white mb-2">Memeriksa status pembayaran</h1>
          <p className="text-neutral-600 dark:text-neutral-300 text-sm">Biasanya selesai dalam beberapa detik.</p>
        </div>
      </main>
    );
  }

  const content: Record<Exclude<View, 'checking'>, { title: string; body: string; steps: string[] }> = {
    paid: {
      title: 'Pembayaran sudah kami terima',
      body: order?.status === 'ISSUED'
        ? 'Terima kasih. Polis Anda juga sudah terbit.'
        : 'Terima kasih. Perlindungan mulai berlaku setelah perusahaan asuransi menerbitkan polis.',
      steps: order?.status === 'ISSUED'
        ? ['Buka aplikasi SurePath untuk melihat polis Anda.']
        : ['Pesanan Anda diperiksa, lalu diteruskan ke perusahaan asuransi.', 'Lihat perkembangannya di aplikasi SurePath. E-polis muncul di sana setelah terbit.'],
    },
    unpaid: {
      title: 'Pembayaran belum kami terima',
      // Polis bisa terbit sebelum dibayar (termin), jadi "belum berlaku" hanya
      // ditulis bila polisnya memang belum terbit.
      body: `${status === 'failed'
        ? 'Transaksi di halaman pembayaran tidak selesai.'
        : 'Kami belum menerima kabar pembayaran untuk pesanan ini.'} ${order?.status === 'ISSUED'
        ? 'Polis sudah terbit, tetapi pembayarannya belum tercatat.'
        : 'Polis belum terbit, jadi perlindungan belum berlaku.'}`,
      steps: [
        'Kalau baru saja membayar, tunggu beberapa menit lalu cek lagi.',
        'Simpan bukti pembayaran dari bank atau dompet digital Anda.',
        'Kalau saldo sudah terpotong tetapi status tidak berubah, hubungi kami dan sebutkan nomor pesanan.',
      ],
    },
    'signed-out': {
      title: 'Status pembayaran belum bisa kami tampilkan',
      body: 'Anda belum masuk ke akun SurePath, jadi kami tidak bisa memeriksa pesanan ini dari sini.',
      steps: [
        'Kalau Anda membuka halaman ini dari tautan SPPA, buka lagi tautan itu. Status pembayarannya tertulis di sana.',
        'Kalau punya akun, masuk lalu buka pesanan Anda.',
        'Simpan bukti pembayaran, dan hubungi agen Anda bila ragu.',
      ],
    },
    unknown: {
      title: 'Status pembayaran belum bisa kami tampilkan',
      body: orderRef
        ? 'Pesanan ini belum bisa diperiksa. Koneksi mungkin terputus, atau pesanannya dibuat dengan akun lain.'
        : 'Halaman ini dibuka tanpa nomor pesanan, jadi tidak ada yang bisa kami periksa.',
      steps: [
        'Buka aplikasi SurePath untuk melihat status pesanan Anda.',
        'Simpan bukti pembayaran, dan hubungi kami bila ragu.',
      ],
    },
  };
  const c = content[view];
  const paid = view === 'paid';
  const waText = encodeURIComponent(`Halo SurePath, saya ingin menanyakan status pembayaran${orderLabel ? ` pesanan ${orderLabel}` : ''}.`);

  return (
    <>
      {paid && !burstDone && (
        <SuccessBurst title={c.title} subtitle={c.body} onDone={() => setBurstDone(true)} />
      )}
      <main className="min-h-[100dvh] bg-white dark:bg-neutral-950 flex flex-col items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm">
          <span className={`mb-5 grid h-14 w-14 place-items-center rounded-2xl ${paid ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'}`}>
            {paid ? <CheckCircle size={28} aria-hidden /> : view === 'unpaid' ? <Clock size={28} aria-hidden /> : <Info size={28} aria-hidden />}
          </span>
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-neutral-900 dark:text-white">{c.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">{c.body}</p>
          {orderLabel && (
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">
              Nomor pesanan: <span className="font-semibold text-neutral-900 dark:text-white break-all">{orderLabel}</span>
            </p>
          )}

          <h2 className="mt-6 text-sm font-semibold text-neutral-900 dark:text-white">Langkah berikutnya</h2>
          <ul className="mt-2 space-y-2">
            {c.steps.map(s => (
              <li key={s} className="flex gap-2.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ds-green" aria-hidden />
                {s}
              </li>
            ))}
          </ul>

          <div className="mt-7 space-y-2.5">
            {(view === 'unpaid' || (view === 'unknown' && orderRef)) && (
              <Button fullWidth size="lg" loading={rechecking} onClick={() => void recheck()}>Cek lagi</Button>
            )}
            {view === 'signed-out' && (
              <Button fullWidth size="lg" onClick={() => { window.location.href = '/login'; }}>Masuk ke akun</Button>
            )}
            {!paid && (
              <a
                href={`https://wa.me/${SUREPATH_WHATSAPP}?text=${waText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-neutral-200 dark:border-white/15 px-4 text-sm font-semibold text-neutral-800 dark:text-neutral-100"
              >
                <MessageCircle size={16} aria-hidden /> Tanya tim SurePath
              </a>
            )}
            <Button fullWidth size="lg" variant={paid ? 'primary' : 'ghost'} onClick={() => { window.location.href = '/'; }}>
              <ArrowLeft size={16} aria-hidden /> Kembali ke SurePath
            </Button>
          </div>
        </div>
      </main>
    </>
  );
};

export default PaymentRedirect;
