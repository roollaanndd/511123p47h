// actionAccess.ts: siapa boleh memanggil action data-gateway yang mana (SEC-02).
//
// Tolak secara bawaan. Dispatcher (data-gateway/index.ts) hanya meneruskan
// action yang ada di tabel ini, jadi action baru wajib diberi keputusan di
// sini dulu (services/__tests__/actionAccess.test.ts gagal bila terlewat).
//
// Tabel ini gerbang PERAN. Pemeriksaan di dalam modul (pemilik baris, tahap
// persetujuan, tingkat akun) tetap berlaku sesudahnya.
//
// INSURANCE_ADMIN bukan staf SurePath. Peran itu bekerja di /insurerapp dengan
// token asuransi (action 'public' di bawah, divalidasi per insurer_id), jadi
// sesi Supabase-nya hanya boleh membaca profilnya sendiri.
//
// Modul murni, tanpa impor Deno, supaya bisa diuji di vitest.

export const CORE_ADMIN_ROLES: readonly string[] = ['MASTER_ADMIN', 'ADMIN'];
export const FINANCE_ROLES: readonly string[] = ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR'];
export const STAFF_ROLES: readonly string[] = [...FINANCE_ROLES, 'OPERATOR'];

const MASTER: readonly string[] = ['MASTER_ADMIN'];
const PRICING: readonly string[] = ['MASTER_ADMIN', 'ADMIN', 'FINANCE_MANAGER'];
const OPS: readonly string[] = ['MASTER_ADMIN', 'ADMIN', 'OPERATOR'];
const MARKETING_OR_STAFF: readonly string[] = [...STAFF_ROLES, 'MARKETING'];

/**
 * 'public'   tanpa sesi, dibatasi laju dan token di modulnya
 * 'internal' hanya service role
 * 'user'     semua akun yang masuk; modul memeriksa pemilik dan peran
 * array      hanya peran yang disebut
 */
export type ActionAccess = 'public' | 'internal' | 'user' | readonly string[];

const forAll = (access: ActionAccess, names: string): Array<[string, ActionAccess]> =>
  names.trim().split(/\s+/).map((n) => [n, access]);

export const ACTION_ACCESS: Readonly<Record<string, ActionAccess>> = Object.fromEntries([
  ...forAll('public', `
    submit_contact_lead request_password_reset request_email_login_link register_with_email
    resend_signup_verification email_unsubscribe insurer_request_login_code insurer_verify_login_code
    get_insurer_review submit_insurer_decision get_insurer_dashboard insurer_logout
    insurer_submit_decision_authed insurer_list_payments insurer_list_claims insurer_claim_photos
    insurer_update_claim insurer_upload_policy insurer_policy_request_upload_url
    insurer_list_order_documents get_public_quotation confirm_public_quotation insurer_list_bulk_batches
    insurer_bulk_request_upload_url insurer_upload_bulk_master_policy insurer_list_b2b_submissions
    insurer_submit_b2b_quote insurer_logo_request_upload_url insurer_update_profile get_public_policy
    get_public_sppa confirm_public_sppa get_payment_availability`),

  ...forAll('internal', 'wacrm_webhook_event'),

  // Akun yang masuk: data milik sendiri, diperiksa di modul lewat caller.ownerIds.
  ...forAll('user', `
    ensure_profile get_my_profile update_my_profile upload_my_avatar get_user_profile update_fcm_token
    accept_agreement get_my_agreement record_tc_acceptance apply_referral list_my_clients admin_list_clients
    request_account_deletion send_welcome_email get_my_notifications mark_my_notification_read
    mark_all_my_notifications_read create_notification
    create_policy_order get_my_orders cancel_my_order get_my_payments get_order_timeline
    create_policy_share_link create_sppa_link record_sppa_agent_attestation
    get_my_claims submit_claim save_quote save_quotation pathy_chat
    get_agent_stats get_leaderboard redeem_coins agent_request_withdrawal get_tier_definitions
    get_my_tier_progress get_my_handler agent_kyc_status agent_upload_kyc_file
    set_pin verify_pin request_pin_reset reset_pin mark_app_downloaded
    list_active_insurers list_purchasable_insurer_products get_product_config get_active_tnc
    upload_validated_document orders_attach_documents documents_signed_url documents_list
    agreements_attach_pdf r2_upload_url r2_confirm_upload r2_download_url
    b2b_bulk_create_batch b2b_bulk_list_batches b2b_bulk_get_batch b2b_decide_quote b2b_my_activity_log
    b2b_my_payments b2b_bulk_cancel_batch b2b_fleet_renewals b2b_create_submission
    b2b_update_draft_submission get_active_b2b_fleet_rate_config list_active_b2b_plans
    create_payment_bill`),

  ...forAll([...CORE_ADMIN_ROLES, 'B2B_CLIENT'], 'list_workshop_partners'),

  // Marketing hanya melihat agen di bawahnya (scope() di marketing.ts).
  ...forAll(MARKETING_OR_STAFF, `
    marketing_list_agents marketing_dashboard_summary marketing_agent_detail marketing_list_activities
    marketing_list_unassigned`),
  ...forAll(['MARKETING'], 'marketing_log_activity'),

  // Staf SurePath termasuk OPERATOR: antrean kerja harian.
  ...forAll(STAFF_ROLES, `
    admin_activity_log admin_activity_summary admin_list_users admin_get_user admin_register_agent
    admin_security_stats admin_traffic_stats admin_list_wa_logs
    admin_list_pending_agents admin_get_agent_detail admin_verify_agent admin_list_policies admin_list_agents
    admin_list_claims admin_update_claim list_contact_leads update_contact_lead
    admin_send_insurer_review_link admin_queue_summary admin_list_orders admin_get_order admin_update_order
    admin_list_withdrawals admin_reject_withdrawal admin_list_insurer_activity
    marketing_assign_agent admin_marketing_overview
    admin_update_b2b_submission admin_create_b2b_quote admin_update_life_application
    admin_create_user_notification admin_list_notifications admin_mark_notification_read
    admin_create_notification admin_mark_all_notifications_read
    admin_list_tiers admin_list_tier_requests admin_approve_tier_request admin_reject_tier_request
    admin_list_b2b_fleet_rate_sets admin_list_b2b_plans admin_list_tnc_documents
    admin_b2b_bulk_request_upload_url admin_b2b_bulk_issue admin_b2b_bulk_assign_insurer
    admin_b2b_bulk_list_batches admin_b2b_bulk_source_url admin_b2b_activity_log
    admin_b2b_bulk_cancel_batch admin_b2b_expire_stale_batches admin_b2b_batch_aging
    admin_b2b_assign_submission_insurer admin_b2b_list_submission_insurers staff_get_agent_kyc`),
  ...forAll(OPS, 'staff_review_agent_kyc'),

  // Angka pendapatan, komisi dan pembayaran SurePath: tidak untuk OPERATOR.
  ...forAll(FINANCE_ROLES, `
    admin_stats admin_analytics_data admin_transaksi_overview admin_list_payments
    admin_financial_reports admin_financial_detail admin_list_commissions admin_update_commission
    admin_create_commission admin_approve_withdrawal award_coins
    admin_list_insurer_finance_terms admin_policy_revenue_report admin_capture_policy_revenue
    finance_request_manual_commission admin_list_manual_commission_requests
    admin_list_insurer_products admin_list_product_configs
    finance_check_payment_status finance_record_manual_transfer finance_decide_manual_transfer
    finance_list_manual_transfers finance_list_refund_tasks finance_resolve_refund_task`),

  ...forAll(PRICING, `
    admin_set_commission_rate admin_assign_agent_tier admin_evaluate_agent_tier admin_evaluate_all_agents
    admin_save_b2b_fleet_rate_set admin_activate_b2b_fleet_rate_set admin_delete_b2b_fleet_rate_set
    admin_save_b2b_plan admin_delete_b2b_plan`),

  // Admin inti: kredensial mitra, akun, harga, isi situs.
  ...forAll(CORE_ADMIN_ROLES, `
    admin_update_user admin_set_user_suspended admin_delete_user
    admin_list_deletion_requests admin_process_deletion_request
    admin_email_overview admin_email_save_template admin_email_reset_template admin_email_set_global
    admin_email_preview admin_email_send_test admin_email_log admin_email_audiences admin_email_send_campaign
    admin_upsert_insurer_finance_terms admin_list_insurer_tokens admin_revoke_insurer_token
    admin_generate_insurer_token admin_list_review_tokens admin_get_insurer_api_config
    admin_rotate_insurer_partner_key admin_create_insurer admin_update_insurer admin_delete_insurer
    admin_save_insurer_product admin_delete_insurer_product admin_save_product_config
    admin_save_ojk_rate_set admin_activate_ojk_rate_set admin_delete_ojk_rate_set
    admin_save_insurer_api_config admin_create_tier admin_update_tier admin_delete_tier admin_reorder_tiers
    admin_save_tnc_document admin_publish_tnc_document admin_delete_tnc_document
    admin_create_mitra admin_create_b2b_user admin_list_b2b_users admin_get_b2b_user admin_update_b2b_user
    admin_set_b2b_user_active admin_create_internal_user admin_link_insurance_admin admin_send_mitra_reset
    admin_upload_kyc_file admin_get_kyc_doc_url`),

  ...forAll(MASTER, `
    admin_invite_user admin_backup_export master_decide_manual_commission admin_delete_b2b_user
    admin_set_mitra_temp_password`),
]);

/** Yang boleh dipanggil akun INSURANCE_ADMIN dengan sesi Supabase-nya. */
export const INSURER_ACCOUNT_ACTIONS: ReadonlySet<string> = new Set(['get_my_profile', 'ensure_profile']);

/** Peran yang diizinkan, atau null bila terbuka untuk semua akun yang masuk. */
export function rolesFor(action: string): readonly string[] | null {
  const access = ACTION_ACCESS[action];
  return typeof access === 'object' ? access : null;
}

export type AccessDecision =
  | { allowed: true }
  | { allowed: false; status: 400 | 403; error: string; code: string };

/** Keputusan untuk pemanggil yang sudah masuk. Publik dan internal dijaga dispatcher. */
export function decideActionAccess(action: string, role: string | null): AccessDecision {
  if (!Object.prototype.hasOwnProperty.call(ACTION_ACCESS, action)) {
    return { allowed: false, status: 400, error: 'Unknown action', code: 'UNKNOWN_ACTION' };
  }
  const access = ACTION_ACCESS[action];
  if (access === 'public' || access === 'internal') return { allowed: true };
  if (role === 'INSURANCE_ADMIN') {
    if (INSURER_ACCOUNT_ACTIONS.has(action)) return { allowed: true };
    return {
      allowed: false, status: 403, code: 'USE_INSURER_APP',
      error: 'Akun Admin Asuransi bekerja di Portal Asuransi. Buka myinsurepath.com/insurerapp dan masuk dengan email kantor.',
    };
  }
  if (access === 'user' || access.includes(role ?? '')) return { allowed: true };
  return { allowed: false, status: 403, error: 'Forbidden: peran Anda tidak punya akses ke fitur ini', code: 'FORBIDDEN' };
}
