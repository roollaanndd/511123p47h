// Teks kecil untuk lembar PIN Mitra (v2.40.0). Dipisah dari komponen supaya
// bisa dites tanpa React.

export type PinPhase = 'enter' | 'confirm' | 'pin' | 'forgot' | 'code' | 'newPin' | 'confirmNew';

/** Nama depan untuk sapaan; jatuh ke bagian depan email, lalu "Mitra". */
export function firstNameOf(name?: string | null, email?: string | null): string {
  const n = (name || '').trim().split(/\s+/)[0];
  if (n) return capitalise(n);
  const local = (email || '').split('@')[0].replace(/[._\-+]+/g, ' ').trim().split(/\s+/)[0];
  return local ? capitalise(local) : 'Mitra';
}

/** Dua huruf inisial untuk lingkaran avatar. */
export function initialsOf(name?: string | null, email?: string | null): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  const local = (email || '').split('@')[0].replace(/[^a-zA-Z]/g, '');
  return local ? local.slice(0, 2).toUpperCase() : 'SP';
}

/** Langkah ke berapa dari berapa, untuk baris di atas judul. Null = tanpa langkah. */
export function stepOf(mode: 'setup' | 'unlock', phase: PinPhase): { index: number; total: number; phases: PinPhase[] } | null {
  const phases: PinPhase[] =
    mode === 'setup' ? ['enter', 'confirm']
      : phase === 'code' || phase === 'newPin' || phase === 'confirmNew' ? ['code', 'newPin', 'confirmNew']
        : [];
  const i = phases.indexOf(phase);
  return i < 0 ? null : { index: i + 1, total: phases.length, phases };
}

/** Baris kecil di atas judul. */
export function eyebrowFor(mode: 'setup' | 'unlock', phase: PinPhase, name?: string | null, email?: string | null): string {
  const step = stepOf(mode, phase);
  if (step) return `${mode === 'setup' ? 'Buat PIN' : 'Reset PIN'} · Langkah ${step.index} dari ${step.total}`;
  if (phase === 'forgot') return 'Reset PIN';
  return `Halo, ${firstNameOf(name, email)}`;
}

function capitalise(w: string): string {
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
}
