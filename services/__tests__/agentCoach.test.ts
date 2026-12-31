// v2.107.0 — panduan penunjuk Apps Mitra: ingatan per akun, urutan titik,
// letak gelembung yang tidak menutupi elemennya, dan penanda di layar aslinya.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  COACH_KEY_PREFIX, coachActive, markCoachDone, markCoachEligible, nextStop, readCoach, restartCoach, skipCoach,
} from '../../components/agent/coach/coachState';
import { SELL_CAR_STOPS, placeBubble } from '../../components/agent/coach/AgCoach';

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

describe('ingatan panduan per akun', () => {
  beforeEach(() => localStorage.clear());

  it('baru tampil setelah Beranda menandai mitra baru, lalu sekali saja', () => {
    expect(coachActive(readCoach('agen-1'))).toBe(false);
    markCoachEligible('agen-1');
    expect(coachActive(readCoach('agen-1'))).toBe(true);
    markCoachDone('agen-1', 'home-start');
    expect(readCoach('agen-1').done).toEqual(['home-start']);
    // Akun lain di HP yang sama tidak ikut.
    expect(coachActive(readCoach('agen-2'))).toBe(false);
  });

  it('dilewati berarti berhenti; "Lihat panduan" memulai lagi dari awal', () => {
    markCoachEligible('agen-1');
    markCoachDone('agen-1', 'home-start');
    skipCoach('agen-1');
    expect(coachActive(readCoach('agen-1'))).toBe(false);
    restartCoach('agen-1');
    const m = readCoach('agen-1');
    expect(coachActive(m)).toBe(true);
    expect(m.done).toEqual([]);
  });

  it('hanya menyimpan daftar titik, tanpa data klien, dan menolak kunci aneh', () => {
    markCoachEligible('agen-1');
    markCoachDone('agen-1', 'holder');
    const raw = localStorage.getItem(`${COACH_KEY_PREFIX}agen-1`) ?? '';
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(['done', 'eligible', 'skipped']);
    markCoachEligible('../x');
    expect(localStorage.length).toBe(1);
    localStorage.setItem(`${COACH_KEY_PREFIX}agen-3`, '{rusak');
    expect(readCoach('agen-3').eligible).toBe(false);
  });
});

describe('titik berikutnya', () => {
  const mem = { eligible: true, done: ['home-start'], skipped: false };

  it('melompati titik yang penandanya tidak ada di layar ini', () => {
    const present = new Set(['insurer-list']);
    expect(nextStop(SELL_CAR_STOPS, mem, (s) => present.has(s.anchor))?.id).toBe('insurer-list');
  });

  it('paling banyak satu titik Beranda dan lima di alur beli, dengan satu kalimat masing-masing', () => {
    expect(SELL_CAR_STOPS[0].id).toBe('home-start');
    expect(SELL_CAR_STOPS.length).toBe(6);
    for (const s of SELL_CAR_STOPS) {
      expect(s.text.split(/[.!?]\s/).length).toBeLessThanOrEqual(2);
      expect(s.text.length).toBeLessThan(110);
    }
    expect(new Set(SELL_CAR_STOPS.map((s) => s.id)).size).toBe(SELL_CAR_STOPS.length);
  });
});

describe('letak gelembung', () => {
  const vw = 390, vh = 844;

  it('di bawah bila muat, di atas bila diminta atau bila bawahnya penuh', () => {
    const top = { top: 120, left: 20, width: 350, height: 60 };
    expect(placeBubble(top, 130, vw, vh)!.top).toBeGreaterThanOrEqual(top.top + top.height);
    expect(placeBubble({ ...top, top: 400 }, 130, vw, vh, 'above')!.top + 130).toBeLessThanOrEqual(400);
    const bottomButton = { top: 770, left: 200, width: 170, height: 56 };
    const b = placeBubble(bottomButton, 130, vw, vh)!;
    expect(b.top + 130).toBeLessThanOrEqual(bottomButton.top);
  });

  it('tidak pernah menutupi elemennya: tanpa tempat, gelembung tidak tampil', () => {
    expect(placeBubble({ top: 70, left: 0, width: 390, height: 700 }, 130, vw, vh)).toBeNull();
  });

  it('selalu di dalam layar kecil', () => {
    const b = placeBubble({ top: 200, left: 300, width: 40, height: 40 }, 130, 320, 568)!;
    expect(b.left).toBeGreaterThanOrEqual(12);
    expect(b.left + b.width).toBeLessThanOrEqual(320 - 12);
  });
});

describe('penanda di layar aslinya', () => {
  it('setiap titik punya penanda di komponennya', () => {
    const src = [
      read('components/agent/AgentHome.tsx'),
      read('components/agent/ui/StnkScanHero.tsx'),
      read('components/agent/VehicleUnderwritingWizard.tsx'),
      read('components/agent/purchase/InsurerChoiceList.tsx'),
    ].join('\n');
    for (const s of SELL_CAR_STOPS) {
      expect(src.includes(`data-coach="${s.anchor}"`) || src.includes(`'${s.anchor}'`)).toBe(true);
    }
  });

  it('panduan tidak menekan atau mengisi apa pun, dan bisa diulang dari daftar langkah', () => {
    const coach = read('components/agent/coach/AgCoach.tsx');
    expect(coach).not.toMatch(/\.click\(\)|\.submit\(|dispatchEvent\(new (Mouse|Pointer)Event/);
    const css = read('src/styles/agent-coach.css');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).toMatch(/\.agc-coach \{[^}]*pointer-events: none/);
    expect(read('components/agent/ui/shell.tsx')).toContain('Lihat panduan');
    expect(read('components/agent/VehicleUnderwritingWizard.tsx')).toContain('onGuide:');
  });
});

describe('gelembung panduan bukan dialog', () => {
  it('memakai role region, bukan dialog, agar tidak terbaca sebagai jendela yang terbuka sendiri', () => {
    const src = readFileSync(resolve(__dirname, '../../components/agent/coach/AgCoach.tsx'), 'utf8');
    expect(src).toContain('role="region"');
    expect(src).not.toContain('role="dialog"');
  });
});
