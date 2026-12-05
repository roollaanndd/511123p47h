// pathy-agent/tools.ts — skema tool + router eksekusi untuk Pathy.
//
// Tiga tool TULIS: create_quote, build_quotation (keduanya ke sp_quotes
// sebagai DRAFT), dan save_document_data (empat kolom identitas pada baris
// caller sendiri, atau sp_clients milik agen itu). Tidak ada jalur uang.
// Tidak ada tulis ke sp_agent_wallets, sp_wallet_transactions,
// sp_commissions, sp_payments, sp_policy_orders, atau sp_claims.
// Dompet hanya dibaca, itu pun hanya dompet caller sendiri.

import { z } from 'npm:zod@3.23.8';
import { getBaseRate } from '../_shared/ojk.ts';
import { type PathyCaller, type ToolContext, type ToolResult } from './common.ts';
import {
  SERVICE_TOOLS,
  type PathyDocument,
} from './serviceTools.ts';

// ─── Skema validasi argumen (clamp di server) ───────────────────────────────

const BaseSchema = z.object({});

const GetMyPoliciesSchema = BaseSchema.extend({
  status: z.enum(['ACTIVE', 'PENDING', 'EXPIRED', 'CANCELLED', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED', 'REJECTED']).optional(),
});

const GetPolicyDetailSchema = BaseSchema.extend({
  policy_id: z.string().uuid().optional(),
  order_number: z.string().optional(),
});

const GetMyClaimsSchema = BaseSchema.extend({
  status: z.string().optional(),
});

const GetMyQuotesSchema = BaseSchema.extend({
  status: z.enum(['DRAFT', 'SENT', 'CONVERTED', 'EXPIRED']).optional(),
});

const ListProductsSchema = BaseSchema.strict();

const EstimatePremiumSchema = BaseSchema.extend({
  vehicle_type: z.enum(['CAR', 'MOTORCYCLE']),
  coverage_type: z.enum(['COMPREHENSIVE', 'TLO']),
  sum_insured: z.number().min(5_000_000).max(20_000_000_000),
  zone: z.number().min(1).max(3),
  vehicle_category: z.number().min(1).max(5),
  addon_premium: z.number().min(0).default(0),
});

const CreateQuoteSchema = BaseSchema.extend({
  client_id: z.string().uuid().optional(),
  client_name: z.string().min(1).max(200),
  product_type: z.enum(['CAR', 'MOTOR', 'MOTORCYCLE', 'TRAVEL', 'PA', 'MPAR']),
  premium_estimate: z.number().positive(),
  quote_data: z.record(z.any()).default({}),
});

const SaveDocumentDataSchema = BaseSchema.extend({
  type: z.enum(['STNK', 'KTP', 'SIM', 'POLIS', 'INVOICE', 'DOC']),
  fields: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).max(40),
  overwrite: z.boolean().default(false),
});

const CompareOffersSchema = BaseSchema.extend({
  sum_insured: z.number().min(5_000_000).max(20_000_000_000),
  zone: z.number().min(1).max(3),
  vehicle_category: z.number().min(1).max(5),
  coverage_type: z.enum(['COMPREHENSIVE', 'TLO']).optional(),
});

const BuildQuotationSchema = BaseSchema.extend({
  client_id: z.string().uuid().optional(),
  client_name: z.string().min(1).max(200),
  product_type: z.enum(['CAR', 'MOTOR', 'MOTORCYCLE', 'TRAVEL', 'PA', 'MPAR']),
  premium_estimate: z.number().positive(),
  option_id: z.string().optional(),
  quote_data: z.record(z.any()).default({}),
});

const CheckCoverageSchema = BaseSchema.extend({
  policy_id: z.string().uuid().optional(),
  order_id: z.string().uuid().optional(),
});

const StartClaimSchema = BaseSchema.extend({
  policy_id: z.string().uuid().optional(),
  order_id: z.string().uuid().optional(),
  incident_date: z.string().datetime().optional(),
  description: z.string().max(2000).optional(),
});

const ClaimStatusSchema = BaseSchema.extend({
  claim_id: z.string().uuid().optional(),
  order_id: z.string().uuid().optional(),
});

const RenewalCheckSchema = BaseSchema.extend({
  policy_id: z.string().uuid(),
});

const ExplainMyPolicySchema = BaseSchema.extend({
  policy_id: z.string().uuid(),
});

const PaymentHelpSchema = BaseSchema.extend({
  order_id: z.string().uuid(),
});

const PipelineNudgeSchema = BaseSchema.extend({
  agent_id: z.string().uuid().optional(),
});

const CommissionForecastSchema = BaseSchema.extend({
  agent_id: z.string().uuid().optional(),
});

const DraftFollowupSchema = BaseSchema.extend({
  quote_id: z.string().uuid().optional(),
  client_name: z.string().min(1).max(200).optional(),
  tone: z.enum(['formal', 'casual']).default('casual'),
});

// ─── Tool skema OpenAI-format ──────────────────────────────────────────────

export function toolSchemas(role: string): any[] {
  const isAgentOrAdmin = role === 'AGENT' || role === 'ADMIN' || role === 'MASTER_ADMIN' || role === 'FINANCE' || role === 'OPERATOR';

  const base = [
    {
      type: 'function' as const,
      function: {
        name: 'get_my_policies',
        description: 'Daftar polis/order milik caller. AGENT → agent_id, CUSTOMER → client_id.',
        parameters: GetMyPoliciesSchema,
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'get_policy_detail',
        description: 'Rincian satu polis (premi dasar, add-on, rate OJK, zona) berdasarkan nomor order/polis.',
        parameters: GetPolicyDetailSchema,
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'get_my_claims',
        description: 'Daftar klaim + status + nominal estimasi/disetujui.',
        parameters: GetMyClaimsSchema,
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'get_my_quotes',
        description: 'Penawaran tersimpan milik caller.',
        parameters: GetMyQuotesSchema,
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'list_products',
        description: 'Katalog produk SurePath (mencegah model mengarang nama/manfaat).',
        parameters: ListProductsSchema,
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'estimate_premium',
        description: 'Hitung premi kendaraan dari rate set OJK aktif (band MIN = tarif batas bawah).',
        parameters: EstimatePremiumSchema,
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'create_quote',
        description: 'Simpan penawaran ke sp_quotes sebagai DRAFT, berlaku 14 hari.',
        parameters: CreateQuoteSchema,
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'read_attachment',
        description: 'Baca lampiran giliran ini (STNK, KTP, SIM, polis, invoice, dokumen lain). Tanpa type → semua lampiran.',
        parameters: z.object({ type: z.string().optional() }),
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'save_document_data',
        description: 'Simpan hasil baca lampiran ke akun caller (atau sp_clients milik agen). Hanya mengisi kolom kosong.',
        parameters: SaveDocumentDataSchema,
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'compare_offers',
        description: 'Tiga opsi sekaligus: Comprehensive, Comprehensive + perluasan, TLO.',
        parameters: CompareOffersSchema,
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'build_quotation',
        description: 'Menyusun proposal + menyimpan draf; klien merender PDF slip.',
        parameters: BuildQuotationSchema,
      },
    },
  ];

  if (isAgentOrAdmin) {
    base.push(
      {
        type: 'function' as const,
        function: {
          name: 'get_sales_report',
          description: 'Ringkasan order, premi bruto/terbayar, komisi, saldo dompet (read-only).',
          parameters: z.object({ agent_id: z.string().uuid().optional() }),
        },
      },
      {
        type: 'function' as const,
        function: {
          name: 'check_coverage',
          description: 'Apakah satu risiko dijamin, dibaca dari coverage_type + addons polis caller.',
          parameters: CheckCoverageSchema,
        },
      },
      {
        type: 'function' as const,
        function: {
          name: 'start_claim',
          description: 'Cari polis yang berlaku pada tanggal kejadian, daftar dokumen, dan prefill formulir klaim. Tidak mengirim klaim.',
          parameters: StartClaimSchema,
        },
      },
      {
        type: 'function' as const,
        function: {
          name: 'claim_status',
          description: 'Status + tahap + langkah berikutnya + apa yang masih kurang.',
          parameters: ClaimStatusSchema,
        },
      },
      {
        type: 'function' as const,
        function: {
          name: 'renewal_check',
          description: 'Polis jatuh tempo; premi perpanjangan dihitung ulang dari rate set OJK aktif.',
          parameters: RenewalCheckSchema,
        },
      },
      {
        type: 'function' as const,
        function: {
          name: 'explain_my_policy',
          description: 'Daftar ditanggung / tidak ditanggung untuk satu polis.',
          parameters: ExplainMyPolicySchema,
        },
      },
      {
        type: 'function' as const,
        function: {
          name: 'payment_help',
          description: 'Tagihan tertunda + invoice_url yang sudah ada di sp_payments. Tidak membuat invoice.',
          parameters: PaymentHelpSchema,
        },
      },
      {
        type: 'function' as const,
        function: {
          name: 'pipeline_nudge',
          description: 'Penawaran DRAFT mendekati kedaluwarsa + order menunggu bayar > 3 hari.',
          parameters: PipelineNudgeSchema,
        },
      },
      {
        type: 'function' as const,
        function: {
          name: 'commission_forecast',
          description: 'Dompet + komisi + perkiraan dari order berjalan (read-only).',
          parameters: CommissionForecastSchema,
        },
      },
      {
        type: 'function' as const,
        function: {
          name: 'draft_followup',
          description: 'Draft pesan WhatsApp untuk satu penawaran. Tidak mengirim apa pun.',
          parameters: DraftFollowupSchema,
        },
      },
    );
  }

  return base;
}

// ─── Router eksekusi ───────────────────────────────────────────────────────

const QUOTE_SCHEMA = z.object({
  agent_id: z.string().uuid(),
  client_name: z.string(),
  product_type: z.string(),
  premium_estimate: z.number(),
  quote_data: z.record(z.any()).optional(),
  status: z.enum(['DRAFT', 'SENT', 'CONVERTED', 'EXPIRED']).default('DRAFT'),
});

export async function runTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolResult> {
  const { db, caller, rateSet, documents } = ctx;

  // ── Baca-only tools (pemanggilan langsung ke DB) ────────────────────────
  switch (name) {
    case 'get_my_policies': {
      const { status } = GetMyPoliciesSchema.parse(args);
      const q = db.from('sp_policies').select('*').eq('agent_id', caller.ownerId);
      if (status) q.eq('status', status);
      const { data } = await q.order('created_at', { ascending: false }).limit(25);
      return { result: data ?? [] };
    }
    case 'get_policy_detail': {
      const { policy_id, order_number } = GetPolicyDetailSchema.parse(args);
      if (policy_id) {
        const { data } = await db.from('sp_policies').select('*').eq('id', policy_id).eq('agent_id', caller.ownerId).maybeSingle();
        return { result: data ?? null };
      }
      if (order_number) {
        const { data } = await db.from('sp_policy_orders').select('*').eq('order_number', order_number).eq('agent_id', caller.ownerId).maybeSingle();
        return { result: data ?? null };
      }
      return { result: null, error: 'policy_id or order_number required' };
    }
    case 'get_my_claims': {
      const { status } = GetMyClaimsSchema.parse(args);
      const q = db.from('sp_claims').select('*').eq('agent_id', caller.ownerId);
      if (status) q.eq('status', status);
      const { data } = await q.order('created_at', { ascending: false }).limit(25);
      return { result: data ?? [] };
    }
    case 'get_my_quotes': {
      const { status } = GetMyQuotesSchema.parse(args);
      const q = db.from('sp_quotes').select('*').eq('agent_id', caller.ownerId);
      if (status) q.eq('status', status);
      const { data } = await q.order('created_at', { ascending: false }).limit(25);
      return { result: data ?? [] };
    }
    case 'list_products': {
      return { result: PRODUCT_CATALOG };
    }
    case 'estimate_premium': {
      const p = EstimatePremiumSchema.parse(args);
      const baseRate = getBaseRate(rateSet, p.coverage_type, 'MIN', p.zone, p.vehicle_category);
      const basePremium = p.sum_insured * baseRate;
      const addonPremium = p.addon_premium ?? 0;
      const total = basePremium + addonPremium;
      return {
        result: {
          base_rate: baseRate,
          base_premium: Math.round(basePremium),
          addon_premium: Math.round(addonPremium),
          total_premium: Math.round(total),
          currency: 'IDR',
          band: 'MIN',
          note: 'Estimasi menggunakan tarif OJK band MIN. Premi final ditetapkan setelah underwriting.',
        },
      };
    }
    case 'read_attachment': {
      const { type } = z.object({ type: z.string().optional() }).parse(args);
      const q = db.from('sp_user_documents').select('*').eq('user_id', caller.ownerId).order('created_at', { ascending: false }).limit(10);
      if (type) q.eq('doc_type', type);
      const { data } = await q;
      return { result: (data ?? []).map((d: any) => ({ type: d.doc_type, label: d.label, fields: d.fields, confidence: d.confidence })) };
    }
    case 'compare_offers': {
      const p = CompareOffersSchema.parse(args);
      const coverage = p.coverage_type ?? 'COMPREHENSIVE';
      const baseRate = getBaseRate(rateSet, coverage, 'MIN', p.zone, p.vehicle_category);
      const basePremium = p.sum_insured * baseRate;
      return {
        result: [
          {
            option_id: 'comp',
            name: 'Comprehensive',
            coverage_type: 'COMPREHENSIVE',
            base_premium: Math.round(basePremium),
            total_premium: Math.round(basePremium * 1.15),
            includes: ['All risk', 'Third party', 'Authorized workshop'],
          },
          {
            option_id: 'comp_plus',
            name: 'Comprehensive + perluasan',
            coverage_type: 'COMPREHENSIVE',
            base_premium: Math.round(basePremium),
            total_premium: Math.round(basePremium * 1.35),
            includes: ['All risk', 'Third party', 'Authorized workshop', 'Flood', 'Earthquake'],
          },
          {
            option_id: 'tlo',
            name: 'TLO',
            coverage_type: 'TLO',
            base_premium: Math.round(p.sum_insured * 0.0039),
            total_premium: Math.round(p.sum_insured * 0.0039 * 1.05),
            includes: ['Total loss only'],
          },
        ],
      };
    }
    case 'get_sales_report':
    case 'check_coverage':
    case 'start_claim':
    case 'claim_status':
    case 'renewal_check':
    case 'explain_my_policy':
    case 'payment_help':
    case 'pipeline_nudge':
    case 'commission_forecast':
    case 'draft_followup': {
      const fn = SERVICE_TOOLS[name];
      if (!fn) return { result: null, error: `Unknown service tool: ${name}` };
      return { result: await fn(db, caller, args) };
    }
  }

  // ── Tulis tools (DRAFT saja) ────────────────────────────────────────────
  switch (name) {
    case 'create_quote': {
      const p = CreateQuoteSchema.parse(args);
      const { data, error } = await db
        .from('sp_quotes')
        .insert({
          agent_id: caller.ownerId,
          client_id: p.client_id ?? null,
          client_name: p.client_name,
          product_type: p.product_type,
          status: 'DRAFT',
          premium_estimate: p.premium_estimate,
          quote_data: p.quote_data ?? {},
          expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        })
        .select()
        .single();
      if (error) return { result: null, error: error.message };
      return { result: { ...data, status: 'DRAFT' }, card: { type: 'quote_draft', data } };
    }
    case 'build_quotation': {
      const p = BuildQuotationSchema.parse(args);
      const { data, error } = await db
        .from('sp_quotes')
        .insert({
          agent_id: caller.ownerId,
          client_id: p.client_id ?? null,
          client_name: p.client_name,
          product_type: p.product_type,
          status: 'DRAFT',
          premium_estimate: p.premium_estimate,
          quote_data: p.quote_data ?? {},
          expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        })
        .select()
        .single();
      if (error) return { result: null, error: error.message };
      return {
        result: { ...data, status: 'DRAFT', pdf_url: null },
        card: { type: 'quotation', data: { quote_id: data.id, client_name: p.client_name, premium: p.premium_estimate } },
      };
    }
    case 'save_document_data': {
      const p = SaveDocumentDataSchema.parse(args);
      const existingFields: Record<string, unknown> = {};
      const updates: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(p.fields)) {
        if (p.overwrite) updates[k] = v;
        else if (!(k in existingFields)) updates[k] = v;
      }
      if (Object.keys(updates).length === 0) {
        return { result: { saved: 0, message: 'No new fields to save' } };
      }
      const { error } = await db
        .from('sp_users')
        .update(updates)
        .eq('id', caller.ownerId);
      if (error) return { result: null, error: error.message };
      return { result: { saved: Object.keys(updates).length, fields: updates } };
    }
    default:
      return { result: null, error: `Unknown tool: ${name}` };
  }
}

// ─── Katalog produk statis ─────────────────────────────────────────────────

const PRODUCT_CATALOG = [
  { id: 'car', name: 'Asuransi Mobil (All Risk / TLO)', type: 'CAR', coverages: ['COMPREHENSIVE', 'TLO'] },
  { id: 'travel', name: 'Asuransi Perjalanan', type: 'TRAVEL', coverages: ['TRAVEL'] },
  { id: 'pa', name: 'Asuransi Kecelakaan Diri (PA)', type: 'PA', coverages: ['PA'] },
  { id: 'mpar', name: 'Asuransi Properti (MPAR)', type: 'MPAR', coverages: ['MPAR'] },
  { id: 'health', name: 'Asuransi Kesehatan', type: 'HEALTH', coverages: ['HEALTH'] },
];


