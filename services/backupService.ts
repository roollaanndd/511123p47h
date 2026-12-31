// Backup manual terenkripsi (v2.71.0, temuan audit admin 16 Des).
//
// Dulu: backup otomatis berjalan dari browser admin mana pun setiap kali portal
// dibuka, menyalin ~35 tabel (termasuk data pribadi nasabah) TANPA enkripsi ke
// public.backups, ditambah isi IndexedDB browser itu. Bila ekspor server ditolak
// (bukan MASTER_ADMIN), ia jatuh ke query langsung dan tetap menyimpan baris.
// Sekarang: hanya MASTER_ADMIN (server sudah membatasi admin_backup_export),
// hanya manual, wajib kata sandi enkripsi, dan isi hanya disimpan terenkripsi.

import { supabase } from './supabaseService';

const BACKUP_SALT = 'SurePath-Backup-Salt-v1';
export const MIN_BACKUP_PASSPHRASE = 12;

// ── Crypto helpers ────────────────────────────────────────────────────────────

async function deriveKey(adminKey: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const raw = await crypto.subtle.importKey('raw', enc.encode(adminKey), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: enc.encode(BACKUP_SALT), iterations: 100_000, hash: 'SHA-256' },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptJSON(json: string, adminKey: string): Promise<string> {
  const key = await deriveKey(adminKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json));
  const buf = new Uint8Array(12 + enc.byteLength);
  buf.set(iv, 0);
  buf.set(new Uint8Array(enc), 12);
  // Dikonversi per potongan: spread argumen untuk ukuran MB melebihi batas stack.
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function decryptBackup(encryptedB64: string, adminKey: string): Promise<string> {
  const key = await deriveKey(adminKey);
  const buf = Uint8Array.from(atob(encryptedB64), c => c.charCodeAt(0));
  const iv = buf.slice(0, 12);
  const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, buf.slice(12));
  return new TextDecoder().decode(dec);
}

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ── Data collection ───────────────────────────────────────────────────────────

async function collectSupabase(): Promise<Record<string, unknown[]>> {
  // Tidak ada jalur cadangan: bila server menolak (bukan MASTER_ADMIN) atau
  // gagal, backup dibatalkan, bukan disimpan setengah jadi.
  const { callGateway } = await import('./db');
  const { data, error } = await callGateway('admin_backup_export', {});
  if (error || !data) throw new Error(error || 'Server menolak membuat salinan.');
  const tables = (data as { tables?: Record<string, unknown[]> }).tables;
  if (!tables || typeof tables !== 'object') throw new Error('Jawaban server tidak terbaca.');
  return tables;
}

// ── Public API ────────────────────────────────────────────────────────────────

export type BackupRecord = BackupMeta;
export interface BackupMeta {
  id: number;
  label: string;
  backup_type: string;
  row_counts: Record<string, number>;
  tables_list: string[];
  backup_size_bytes: number;
  checksum: string;
  created_at: string;
}

export async function listBackups(): Promise<BackupMeta[]> {
  const { data, error } = await supabase
    .from('backups')
    .select('id, label, backup_type, row_counts, tables_list, backup_size_bytes, checksum, created_at')
    .order('created_at', { ascending: false })
    .limit(30);
  // Daftar kosong berarti belum ada salinan; gagal memuat bukan daftar kosong.
  if (error) throw new Error(error.message);
  return (data as BackupMeta[]) ?? [];
}

export interface BackupResult {
  success: boolean;
  label: string;
  rowCounts: Record<string, number>;
  sizeBytes: number;
  error?: string;
}

export async function performBackup(passphrase: string): Promise<BackupResult> {
  try {
    if (typeof passphrase !== 'string' || passphrase.length < MIN_BACKUP_PASSPHRASE) {
      throw new Error(`Kata sandi enkripsi minimal ${MIN_BACKUP_PASSPHRASE} karakter.`);
    }
    const supa = await collectSupabase();
    const payload = { version: 'SP_BACKUP_v3', exportedAt: new Date().toISOString(), supabase: supa };
    const json = JSON.stringify(payload);
    const checksum = await sha256hex(json);
    const rowCounts: Record<string, number> = Object.fromEntries(
      Object.entries(supa).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]),
    );
    const tablesList = Object.keys(supa);
    const encryptedData = await encryptJSON(json, passphrase);
    const label = `manual_${new Date().toISOString().split('T')[0]}_${Date.now()}`;

    const { error } = await supabase.from('backups').insert({
      label,
      // Isi data hanya di encrypted_data; payload hanya ringkasan.
      payload: { rowCounts, exportedAt: payload.exportedAt, checksum, encrypted: true },
      row_counts: rowCounts,
      encrypted_data: encryptedData,
      checksum,
      backup_type: 'MANUAL',
      tables_list: tablesList,
      backup_size_bytes: json.length,
    });
    if (error) throw new Error(error.message);
    return { success: true, label, rowCounts, sizeBytes: json.length };
  } catch (e: any) {
    return { success: false, label: '', rowCounts: {}, sizeBytes: 0, error: e?.message ?? String(e) };
  }
}

export async function downloadBackup(backupId: number | string): Promise<void> {
  const { data, error } = await supabase
    .from('backups')
    .select('label, payload, row_counts, encrypted_data, created_at')
    .eq('id', Number(backupId))
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Salinan ini tidak ditemukan.');
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.label ?? 'surepath_backup'}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
