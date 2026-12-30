// Notifikasi Admin (sp_admin_notifications) di dalam Meja kerja: ikon, dan ke mana
// setiap baris membawa Admin. Bila server menyertakan nomor order, klaim, atau
// batch-nya, yang terbuka adalah berkas itu sendiri; selain itu menunya.
import { berkasDariNotifikasi, bacaIdBerkas, idBerkas } from '../../../services/berkas';
import type { SpAdminNotification } from '../../../services/supabaseService';
import type { PaperIconName } from '../../shared/meja/ikon';

export type KabarServer = Pick<SpAdminNotification, 'type' | 'order_id' | 'metadata'>;

const MENU_JENIS: Record<string, string> = { order: 'policy_orders', klaim: 'claims_admin', batch: 'b2b', pengajuan: 'b2b', penarikan: 'withdrawals', endorsemen: 'endorsements' };

export function tujuanKabar(n: KabarServer): { menu: string | null; berkas: string | null } {
  const tipe = String(n.type ?? '').toUpperCase();
  const meta = (n.metadata ?? {}) as Record<string, unknown>;
  const order = n.order_id ?? meta.order_id;
  const berkas = berkasDariNotifikasi({ metadata: meta } as Parameters<typeof berkasDariNotifikasi>[0])
    ?? (order ? bacaIdBerkas(idBerkas('order', String(order))) : null);
  if (berkas) return { menu: MENU_JENIS[berkas.split('-')[0]] ?? null, berkas };
  if (tipe === 'NEW_AGENT' || tipe.startsWith('AGENT_')) return { menu: 'agents', berkas: null };
  if (tipe === 'NEW_CUSTOMER' || tipe === 'NEW_ADMIN') return { menu: 'user_mgmt', berkas: null };
  if (tipe.includes('WITHDRAWAL')) return { menu: 'withdrawals', berkas: null };
  if (tipe.includes('TIER')) return { menu: 'tier_promo', berkas: null };
  if (tipe.includes('B2B')) return { menu: 'b2b', berkas: null };
  if (tipe.startsWith('WA_')) return { menu: 'wa_crm', berkas: null };
  if (tipe.includes('CLAIM')) return { menu: 'claims_admin', berkas: null };
  if (tipe.includes('PAYMENT') || tipe.startsWith('BILLING_')) return { menu: 'payments', berkas: null };
  if (tipe.includes('ORDER') || tipe.startsWith('POLICY_')) return { menu: 'policy_orders', berkas: null };
  if (tipe.startsWith('INSURER_')) return { menu: 'insurers', berkas: null };
  return { menu: null, berkas: null };
}

const IKON_MENU: Record<string, PaperIconName> = {
  agents: 'network', user_mgmt: 'profile', withdrawals: 'withdraw', tier_promo: 'rank', b2b: 'bag', wa_crm: 'chat',
  claims_admin: 'claims', payments: 'wallet', policy_orders: 'policy', insurers: 'bank', endorsements: 'endorsements',
};
export function ikonKabar(n: KabarServer): PaperIconName {
  const tipe = String(n.type ?? '').toUpperCase();
  if (tipe === 'SECURITY' || tipe === 'CLAIM_FRAUD_ALERT') return 'lock';
  // Order yang ditolak database adalah gangguan sistem, bukan pekerjaan polis.
  if (tipe === 'ORDER_SAVE_FAILED') return 'settings';
  return IKON_MENU[tujuanKabar(n).menu ?? ''] ?? 'bell';
}
