// trail.ts — membaca jejak aktivitas (sp_trail) untuk layar Admin (v2.107.0).
//
// Hanya admin inti. Operator, keuangan, asuransi, dan mitra tidak membaca jejak
// ini: di dalamnya ada uang, alamat email, dan siapa membuka data siapa.
// Pencariannya fungsi database sp_trail_search, yang juga menutup angka
// pendapatan SurePath.
import type { ActionResult, GatewayContext } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';

const KINDS = new Set(['EMAIL', 'PENGAJUAN', 'UANG', 'AKSES', 'PENGATURAN', 'EKSPOR', 'BACA', 'SISTEM']);
const TYPES = new Set(['order', 'b2b', 'mitra', 'asuransi', 'email', 'pengguna']);
const json = (body: unknown, status = 200): ActionResult => ({ body, status });

export async function handleTrailAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  if (action !== 'admin_trail') return null;
  const { db, caller, params } = ctx;
  if (!caller.isCoreAdmin) return json({ error: 'Forbidden: core admin only' }, 403);
  const p: Record<string, unknown> = { limit: 60 };
  if (typeof params.q === 'string' && params.q.trim()) p.q = params.q.trim().slice(0, 120);
  if (params.kind !== undefined) {
    if (!KINDS.has(String(params.kind))) return json({ error: 'Jenis kejadian tidak dikenal' }, 400);
    p.kind = String(params.kind);
  }
  if (params.focus_type !== undefined) {
    if (!TYPES.has(String(params.focus_type)) || typeof params.focus_id !== 'string') return json({ error: 'Pilihan tidak dikenal' }, 400);
    p.focus_type = String(params.focus_type);
    p.focus_id = params.focus_id.trim().slice(0, 254);
  }
  if (params.before !== undefined) {
    const before = Number(params.before);
    if (!Number.isSafeInteger(before) || before < 1) return json({ error: 'Halaman tidak dikenal' }, 400);
    p.before = before;
  }
  const { data, error } = await db.rpc('sp_trail_search', { p });
  if (error) { const e = safeError(error); return json(e.body, e.status); }
  return json({ data });
}
