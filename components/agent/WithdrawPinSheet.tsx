// WithdrawPinSheet: PIN sebelum dana ditarik (SEC-05).
//
// PIN diperiksa server di dalam aksi penarikan itu sendiri; lembar ini hanya
// mengumpulkan angkanya. Nilainya hidup di memori komponen, tidak disimpan.
// Mitra yang belum punya PIN membuatnya di sini, dan yang lupa meresetnya
// lewat kode email, tanpa kehilangan isian penarikan.
import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { PIN_LENGTH, requestPinReset, resetAgentPin, setAgentPin } from '../../services/agentPin';
import { isWeakPin } from '../../services/agentSecurity';
import CodeDigits, { type CodeDigitsHandle } from '../shared/CodeDigits';
import { AgBottomSheet } from './ui/kit';

type Phase = 'pin' | 'create' | 'confirm' | 'code';

export interface PinRejection { code?: string; error: string }

interface Props {
  open: boolean;
  /** Mis. "Rp 500.000". */
  amountLabel: string;
  /** Kirim penarikan dengan PIN. Kembalikan null bila selesai (berhasil atau ditangani layar induk). */
  onSubmit: (pin: string) => Promise<PinRejection | null>;
  onClose: () => void;
}

const COPY: Record<Phase, { title: string; body: string; label: string }> = {
  pin: { title: 'Masukkan PIN', body: 'PIN yang sama dengan yang kamu pakai untuk membuka aplikasi.', label: 'PIN 6 digit' },
  create: { title: 'Buat PIN', body: 'Pilih 6 angka yang tidak mudah ditebak. PIN dipakai setiap kali kamu menarik dana.', label: 'PIN baru 6 digit' },
  confirm: { title: 'Ulangi PIN', body: 'Masukkan PIN yang sama sekali lagi.', label: 'Ulangi PIN 6 digit' },
  code: { title: 'Kode dari email', body: 'Masukkan 6 digit kode reset yang kami kirim. Berlaku 10 menit.', label: 'Kode reset 6 digit' },
};

const WithdrawPinSheet: React.FC<Props> = ({ open, amountLabel, onSubmit, onClose }) => {
  const [phase, setPhase] = useState<Phase>('pin');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const firstPin = useRef('');
  const resetCode = useRef('');
  const digits = useRef<CodeDigitsHandle>(null);

  useEffect(() => {
    if (open) return;
    setPhase('pin'); setValue(''); setError(null);
    firstPin.current = ''; resetCode.current = '';
  }, [open]);

  const go = (next: Phase, message: string | null = null) => {
    setPhase(next);
    setValue('');
    setError(message);
    if (message) setErrorKey(k => k + 1);
    window.setTimeout(() => digits.current?.focus(), 30);
  };

  const submit = async (pin: string) => {
    const rejected = await onSubmit(pin);
    if (!rejected) return;
    if (rejected.code === 'PIN_NOT_SET') go('create');
    else go('pin', rejected.error);
  };

  const complete = async (v: string) => {
    if (running.current) return;
    if (phase === 'create') {
      if (isWeakPin(v)) { go('create', 'PIN ini terlalu mudah ditebak. Pilih kombinasi lain.'); return; }
      firstPin.current = v;
      go('confirm');
      return;
    }
    if (phase === 'code') { resetCode.current = v; go('create'); return; }
    if (phase === 'confirm' && v !== firstPin.current) { go('create', 'PIN tidak sama. Ulangi dari awal.'); return; }

    running.current = true;
    setBusy(true);
    try {
      if (phase === 'confirm') {
        try {
          if (resetCode.current) await resetAgentPin(resetCode.current, v);
          else await setAgentPin(v);
        } catch (e) {
          const back: Phase = resetCode.current ? 'code' : 'create';
          resetCode.current = '';
          go(back, e instanceof Error ? e.message : 'PIN belum tersimpan. Coba lagi.');
          return;
        }
      }
      await submit(v);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const forgot = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await requestPinReset();
      go('code');
    } catch (e) {
      go('pin', e instanceof Error ? e.message : 'Kode belum terkirim. Coba lagi.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const copy = COPY[phase];
  // PIN pertama yang dibuat tanpa kode email belum bisa dipakai 24 jam (server yang menahan).
  const firstPinNote = phase === 'create' && !resetCode.current ? ' Demi keamanan, dana baru bisa ditarik 24 jam setelah PIN pertama dibuat.' : '';
  return (
    <AgBottomSheet open={open} onClose={() => { if (!busy) onClose(); }} title={copy.title} subtitle={`Tarik dana ${amountLabel}`}>
      <div className="space-y-4 pb-2">
        <p className="text-xs leading-relaxed text-ds-ink2">{copy.body}{firstPinNote}</p>
        <CodeDigits
          key={phase}
          ref={digits}
          value={value}
          onChange={v => { if (running.current) return; setError(null); setValue(v.replace(/\D/g, '').slice(0, PIN_LENGTH)); }}
          onComplete={v => void complete(v)}
          length={PIN_LENGTH}
          masked={phase !== 'code'}
          disabled={busy}
          invalid={!!error}
          errorKey={errorKey}
          checking={busy}
          autoFocus
          label={copy.label}
          describedBy={error ? 'wd-pin-error' : undefined}
          oneTimeCode={phase === 'code'}
        />
        <div aria-live="polite" className="min-h-[1.5rem]">
          {error && (
            <p id="wd-pin-error" role="alert" className="flex items-start gap-1.5 text-xs font-bold text-ds-red">
              <AlertCircle size={14} className="mt-0.5 shrink-0" /> <span>{error}</span>
            </p>
          )}
        </div>
        {phase === 'pin' && (
          <button type="button" onClick={() => void forgot()} disabled={busy} className="ag-press min-h-[44px] text-xs font-bold text-brand-700 dark:text-brand-300">
            Lupa PIN? Kirim kode reset ke email
          </button>
        )}
      </div>
    </AgBottomSheet>
  );
};

export default WithdrawPinSheet;
