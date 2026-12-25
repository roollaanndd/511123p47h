/**
 * clientContactAndAgentCode.test.ts — v2.37.0.
 *
 * Mengunci dua hal:
 * 1. Chip penanggung hanya menampilkan kode agen, "Mitra", atau "Langsung".
 * 2. Saat Mitra menjual Travel, PA atau MPAR untuk nasabah, form mulai kosong
 *    dan kontak Mitra tidak pernah dipakai sebagai cadangan data nasabah.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { agentCodeLabel, agentCodeSearchText } from '../insurerAgentCode';
import {
  initialContact, isClientContactComplete, isValidEmail, isValidIdPhone, orderContactFields, sellsForClient,
} from '../clientContactForm';

const agent = { role: 'AGENT', name: 'BUDI MITRA', phone: '081211112222', email: 'budi@mitra.id', ktp: '3171000000000001' };
const customer = { role: 'CUSTOMER', name: 'SITI', phone: '081333344444', email: 'siti@mail.id', ktp: '3171000000000002' };

describe('agentCodeLabel', () => {
  it('menampilkan kode agen bila ada', () => {
    const l = agentCodeLabel({ agent_code: 'SP-20810', order_source: 'MITRA' });
    expect(l).toMatchObject({ text: 'SP-20810', kind: 'code' });
    expect(l.hint).toContain('SP-20810');
  });
  it('Mitra tanpa kode tetap tidak membawa data agen', () => {
    expect(agentCodeLabel({ agent_code: null, order_source: 'MITRA' })).toMatchObject({ text: 'Mitra', kind: 'mitra' });
  });
  it('order langsung', () => {
    expect(agentCodeLabel({ order_source: 'LANGSUNG' })).toMatchObject({ text: 'Langsung', kind: 'direct' });
    expect(agentCodeLabel({})).toMatchObject({ kind: 'direct' });
  });
  it('teks pencarian huruf kecil', () => {
    expect(agentCodeSearchText({ agent_code: 'SP-20810' })).toBe('sp-20810');
  });
});

describe('clientContactForm', () => {
  it('Mitra menjual untuk nasabah, nasabah tidak', () => {
    expect(sellsForClient(agent)).toBe(true);
    expect(sellsForClient(customer)).toBe(false);
    expect(sellsForClient(null)).toBe(false);
  });
  it('form Mitra mulai kosong, form nasabah terisi akunnya', () => {
    expect(initialContact(agent)).toEqual({ name: '', phone: '', email: '', ktp: '' });
    expect(initialContact(customer)).toEqual({ name: 'SITI', phone: '081333344444', email: 'siti@mail.id', ktp: '3171000000000002' });
  });
  it('kontak Mitra tidak pernah jadi cadangan data nasabah', () => {
    const f = orderContactFields(agent, { name: 'ANI', phone: '', email: '', ktp: '' });
    expect(f.client_name).toBe('ANI');
    expect(f.client_phone).toBeUndefined();
    expect(f.client_email).toBeUndefined();
    expect(f.client_ktp).toBeUndefined();
    expect(JSON.stringify(f)).not.toContain(agent.phone);
    expect(JSON.stringify(orderContactFields(agent, {}))).not.toContain('BUDI');
  });
  it('nasabah memakai akunnya sebagai cadangan', () => {
    expect(orderContactFields(customer, {})).toMatchObject({ client_name: 'SITI', client_phone: '081333344444' });
  });
  it('validasi nomor HP dan email', () => {
    for (const ok of ['081234567890', '+6281234567890', '62812345678', '8123456789']) expect(isValidIdPhone(ok)).toBe(true);
    for (const bad of ['', '021555555', '0812', '1234567890', null]) expect(isValidIdPhone(bad)).toBe(false);
    expect(isValidEmail('')).toBe(true);
    expect(isValidEmail('a@b.co')).toBe(true);
    expect(isValidEmail('a@b')).toBe(false);
  });
  it('data nasabah lengkap butuh nama dan HP valid', () => {
    expect(isClientContactComplete({ name: 'ANI', phone: '081234567890' })).toBe(true);
    expect(isClientContactComplete({ name: 'AN', phone: '081234567890' })).toBe(false);
    expect(isClientContactComplete({ name: 'ANI', phone: '0812' })).toBe(false);
    expect(isClientContactComplete({ name: 'ANI', phone: '081234567890', email: 'x@' })).toBe(false);
  });
});

describe('wizard memakai data nasabah, bukan akun Mitra', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, '../../components', p), 'utf8');
  for (const file of ['PAInsuranceWizard.tsx', 'TravelInsuranceWizard.tsx', 'MPARInsuranceWizard.tsx']) {
    it(file, () => {
      const src = read(file);
      expect(src).toContain('orderContactFields(currentUser');
      expect(src).toContain('isClientContactComplete');
    });
  }
  it('komponen penanggung hanya memakai kode agen', () => {
    for (const p of ['insurer/meja/MenuAsuransi.tsx', 'insurer/InsurerDashboard.tsx', 'insurer/InsurerPortal.tsx', 'insurer/meja/IsiAsuransi.tsx', 'insurer/meja/PanelAsuransi.tsx']) {
      expect(read(p)).not.toMatch(/agent_name|agentName|agent_phone|agent_email|agent_id/);
    }
  });
});
