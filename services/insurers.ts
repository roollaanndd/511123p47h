// Insurers, insurer products, product commission configs, OJK rate sets and
// vehicle market-value overrides.

import { supabase, callGateway } from './db';
import { sanitizeUwRules } from '../supabase/functions/_shared/underwriting';
import type {
  SpInsurer,
  SpInsurerProduct,
  SpProductConfig,
  SpVehicleOverride,
  SpOjkRateSet,
  AvailableInsurerProductsResult,
} from './dbTypes';

// ─── Product Commission & Coin Configs ───────────────────────────────────────

// v2.22.1 — tarif komisi/diskon/koin dibaca lewat gateway: hanya agen, admin
// inti dan finance yang menerimanya. Peran lain mendapat null / tanpa tarif.
export async function getProductConfigs(): Promise<SpProductConfig[]> {
  const { data, error } = await callGateway('admin_list_product_configs', {});
  if (error) { console.error('getProductConfigs:', error); return []; }
  return (data ?? []) as SpProductConfig[];
}

export async function getProductConfig(productCode: string): Promise<SpProductConfig | null> {
  const { data, error } = await callGateway('get_product_config', { product_code: productCode });
  if (error) { console.error('getProductConfig:', error); return null; }
  return data as SpProductConfig | null;
}

export async function updateProductConfig(id: string, updates: Partial<SpProductConfig>): Promise<boolean> {
  const { error } = await supabase
    .from('sp_product_configs')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) { console.error('updateProductConfig:', error); return false; }
  return true;
}

export async function createProductConfig(
  data: Omit<SpProductConfig, 'id' | 'created_at' | 'updated_at'>
): Promise<SpProductConfig | null> {
  const { data: result, error } = await supabase
    .from('sp_product_configs')
    .insert(data)
    .select()
    .single();
  if (error) { console.error('createProductConfig:', error); return null; }
  return result as SpProductConfig;
}

// ─── Insurer CRUD ─────────────────────────────────────────────────────────────

export async function getInsurers(): Promise<SpInsurer[]> {
  const { data, error } = await supabase
    .from('sp_insurers')
    .select('*')
    .order('name');
  if (error) { console.error('getInsurers:', error); return []; }
  return (data ?? []) as SpInsurer[];
}

/** Daftar insurer aktif untuk UI klien/agent — via gateway. Field terbatas
 *  pada identitas + kustomisasi tampilan clay (v2.9.15): kontak PIC dan
 *  konfig API sengaja TIDAK dikirim ke klien non-admin. */
export async function listActiveInsurers(): Promise<SpInsurer[]> {
  const { data, error } = await callGateway('list_active_insurers', {});
  if (error) { console.error('listActiveInsurers:', error); return []; }
  return (data ?? []) as SpInsurer[];
}

export async function createInsurer(payload: Omit<SpInsurer, 'id' | 'created_at'>): Promise<SpInsurer | null> {
  const { data, error } = await supabase
    .from('sp_insurers')
    .insert(payload)
    .select()
    .single();
  if (error) { console.error('createInsurer:', error); return null; }
  return data as SpInsurer;
}

export async function updateInsurer(id: string, payload: Partial<SpInsurer>): Promise<boolean> {
  const { error } = await callGateway('admin_update_insurer', { insurer_id: id, ...payload });
  if (error) { console.error('updateInsurer:', error); return false; }
  return true;
}

export async function deleteInsurer(id: string): Promise<boolean> {
  const { error } = await callGateway('admin_delete_insurer', { insurer_id: id });
  if (error) { console.error('deleteInsurer:', error); return false; }
  return true;
}

// ─── Insurer Product CRUD ─────────────────────────────────────────────────────

export async function getActiveInsurerIdsForProduct(productType: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('sp_insurer_products')
    .select('insurer_id')
    .eq('product_type', productType)
    .eq('is_active', true);
  if (error) { console.error('getActiveInsurerIdsForProduct:', error); return []; }
  return [...new Set((data ?? []).map((row: any) => String(row.insurer_id)).filter(Boolean))];
}

export async function getInsurerProducts(insurer_id?: string): Promise<SpInsurerProduct[]> {
  const { data, error } = await callGateway('admin_list_insurer_products', insurer_id ? { insurer_id } : {});
  if (error) { console.error('getInsurerProducts:', error); return []; }
  return (data ?? []).map((r: any) => ({
    ...r,
    insurer_name: r.sp_insurers?.name,
    insurer_code: r.sp_insurers?.code,
  })) as SpInsurerProduct[];
}

export async function getAvailableInsurerProducts(
  vehicleType: string,
  coverageType: string,
  vehicleAgeYears: number,
): Promise<AvailableInsurerProductsResult> {
  const { data, error } = await callGateway('list_purchasable_insurer_products', { vehicle_type: vehicleType, coverage_type: coverageType });
  if (error) { console.error('getAvailableInsurerProducts:', error); return { products: [], excludedByAgeCount: 0 }; }
  const activeRows = ((data ?? []) as any[]).filter((r: any) => r.sp_insurers?.is_active);
  const products = activeRows
    .filter((r: any) => !r.max_vehicle_age_years || vehicleAgeYears <= r.max_vehicle_age_years)
    .map((r: any) => ({
      ...r,
      insurer_name: r.sp_insurers?.name,
      insurer_code: r.sp_insurers?.code,
      insurer_logo_url: r.sp_insurers?.logo_url,
    })) as SpInsurerProduct[];
  return { products, excludedByAgeCount: activeRows.length - products.length };
}

/**
 * v2.19.0 — semua produk aktif dari asuransi aktif untuk satu jenis kendaraan
 * dan cakupan, TANPA menyaring usia kendaraan. Wizard pembelian menilai sendiri
 * kelayakan tiap produk (batas usia lama + aturan underwriting uw_rules) dan
 * menampilkan yang tidak memenuhi syarat beserta alasannya, bukan
 * menyembunyikannya. Bila satu asuransi punya baris cakupan persis dan baris
 * 'ALL', baris yang persis dipakai.
 */
export async function listPurchasableInsurerProducts(
  vehicleType: string,
  coverageType: string,
): Promise<SpInsurerProduct[]> {
  const { data, error } = await callGateway('list_purchasable_insurer_products', { vehicle_type: vehicleType, coverage_type: coverageType });
  if (error) { console.error('listPurchasableInsurerProducts:', error); throw new Error(String(error)); }
  const byInsurer = new Map<string, any>();
  for (const r of (data ?? []) as any[]) {
    if (!r.sp_insurers?.is_active) continue;
    const prev = byInsurer.get(r.insurer_id);
    if (!prev || (prev.vehicle_coverage === 'ALL' && r.vehicle_coverage === coverageType)) {
      byInsurer.set(r.insurer_id, r);
    }
  }
  return [...byInsurer.values()]
    .map((r: any) => ({
      ...r,
      insurer_name: r.sp_insurers?.name,
      insurer_code: r.sp_insurers?.code,
      insurer_logo_url: r.sp_insurers?.logo_url,
      insurer_description: r.sp_insurers?.description ?? null,
      insurer_highlight_bullets: Array.isArray(r.sp_insurers?.highlight_bullets) ? r.sp_insurers.highlight_bullets : null,
      insurer_featured: Boolean(r.sp_insurers?.featured),
      insurer_sort_order: Number(r.sp_insurers?.sort_order ?? 0),
      // Bentuk data dijamin konsisten (array selalu ada) walau JSON di DB
      // diubah manual; engine yang sama juga dipakai server.
      uw_rules: r.uw_rules ? sanitizeUwRules(r.uw_rules) : null,
    }) as SpInsurerProduct)
    .sort((a, b) => (a.insurer_sort_order ?? 0) - (b.insurer_sort_order ?? 0)
      || String(a.insurer_name ?? '').localeCompare(String(b.insurer_name ?? ''), 'id'));
}

export async function createInsurerProduct(payload: Omit<SpInsurerProduct, 'id' | 'created_at' | 'updated_at' | 'insurer_name' | 'insurer_code'>): Promise<boolean> {
  const { error } = await callGateway('admin_save_insurer_product', payload as any);
  if (error) { console.error('createInsurerProduct:', error); return false; }
  return true;
}

export async function updateInsurerProduct(id: string, payload: Partial<SpInsurerProduct>): Promise<boolean> {
  const { error } = await callGateway('admin_save_insurer_product', { id, ...payload } as any);
  if (error) { console.error('updateInsurerProduct:', error); return false; }
  return true;
}

export async function deleteInsurerProduct(id: string): Promise<boolean> {
  const { error } = await callGateway('admin_delete_insurer_product', { product_id: id });
  if (error) { console.error('deleteInsurerProduct:', error); return false; }
  return true;
}

// ─── OJK Rate Set CRUD (services/ojkRates.ts CMS) ─────────────────────────────

export async function getActiveOjkRateSet(): Promise<SpOjkRateSet | null> {
  const { data, error } = await supabase
    .from('sp_ojk_rate_sets')
    .select('*')
    .eq('is_active', true)
    .maybeSingle();
  if (error) { console.error('getActiveOjkRateSet:', error); return null; }
  return data as SpOjkRateSet | null;
}

export async function getAllOjkRateSets(): Promise<SpOjkRateSet[]> {
  const { data, error } = await supabase
    .from('sp_ojk_rate_sets')
    .select('*')
    .order('effective_date', { ascending: false });
  if (error) { console.error('getAllOjkRateSets:', error); return []; }
  return (data ?? []) as SpOjkRateSet[];
}

/** `error`: alasan dari server, misalnya tarif yang belum lengkap. */
export interface OjkRateSetResult { ok: boolean; error?: string }

export async function createOjkRateSet(payload: Omit<SpOjkRateSet, 'id' | 'created_at' | 'updated_at'>): Promise<OjkRateSetResult> {
  const { error } = await callGateway('admin_save_ojk_rate_set', payload as any);
  if (error) { console.error('createOjkRateSet:', error); return { ok: false, error: String(error) }; }
  return { ok: true };
}

export async function updateOjkRateSet(id: string, payload: Partial<SpOjkRateSet>): Promise<boolean> {
  // OJK rate set updates are less common — use direct update for now (read-only tables)
  const { error } = await supabase
    .from('sp_ojk_rate_sets')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) { console.error('updateOjkRateSet:', error); return false; }
  return true;
}

export async function activateOjkRateSet(id: string): Promise<OjkRateSetResult> {
  const { error } = await callGateway('admin_activate_ojk_rate_set', { rate_set_id: id });
  if (error) { console.error('activateOjkRateSet:', error); return { ok: false, error: String(error) }; }
  return { ok: true };
}

export async function deleteOjkRateSet(id: string): Promise<boolean> {
  const { error } = await callGateway('admin_delete_ojk_rate_set', { rate_set_id: id });
  if (error) { console.error('deleteOjkRateSet:', error); return false; }
  return true;
}

// ─── Vehicle Override CRUD ────────────────────────────────────────────────────

export async function getVehicleOverrides(): Promise<SpVehicleOverride[]> {
  const { data, error } = await supabase
    .from('sp_vehicle_overrides')
    .select('*')
    .order('brand')
    .order('model');
  if (error) { console.error('getVehicleOverrides:', error); return []; }
  return (data ?? []) as SpVehicleOverride[];
}

export async function upsertVehicleOverride(payload: Omit<SpVehicleOverride, 'id' | 'created_at'>): Promise<boolean> {
  const { error } = await supabase
    .from('sp_vehicle_overrides')
    .upsert({ ...payload, updated_at: new Date().toISOString() }, { onConflict: 'brand,model' });
  if (error) { console.error('upsertVehicleOverride:', error); return false; }
  return true;
}

export async function getVehicleMarketValue(brand: string, model: string, year: number): Promise<number | null> {
  const { data, error } = await supabase
    .from('sp_vehicle_overrides')
    .select('market_value_rp, list_price_m, ref_year, discount_rate, is_active')
    .ilike('brand', brand)
    .ilike('model', model)
    .eq('is_active', true)
    .order('ref_year', { ascending: false })
    .limit(5);
  if (error || !data || data.length === 0) return null;
  const closest = (data as SpVehicleOverride[]).reduce((best, row) => {
    return Math.abs(row.ref_year - year) < Math.abs(best.ref_year - year) ? row : best;
  }, data[0] as SpVehicleOverride);
  if (closest.market_value_rp && closest.market_value_rp > 0) return closest.market_value_rp;
  if (closest.list_price_m && closest.list_price_m > 0) {
    const yearDiff = Math.max(0, new Date().getFullYear() - year);
    const dep = closest.discount_rate > 0 ? closest.discount_rate : 0.15;
    return Math.round(closest.list_price_m * 1_000_000 * Math.pow(1 - dep, yearDiff));
  }
  return null;
}
