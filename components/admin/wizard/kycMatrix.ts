// KYC matrix — per-role identity fields + document requirements.
//
// One source of truth for the AddUserWizard: both the "Identitas" step and
// the "Dokumen KYC" step read from here, as does the server when it
// validates what the gateway was given. Keep this file pure data (no React,
// no imports from the app) so the server can mirror it in Deno if needed.
//
// Role taxonomy follows UserRole + an extra 'B2B_CLIENT' bucket (the wizard
// lets admin pick it even though the enum lists it alongside internal roles).

export type WizardRole =
  | 'AGENT'
  | 'MASTER_ADMIN' | 'ADMIN'
  | 'FINANCE' | 'FINANCE_MANAGER' | 'FINANCE_DIRECTOR'
  | 'OPERATOR' | 'INSURANCE_ADMIN'
  | 'B2B_CLIENT';

export type FieldType = 'text' | 'email' | 'tel' | 'textarea' | 'select';

export interface WizardField {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  required?: boolean;
  /** For select */
  options?: Array<{ value: string; label: string }>;
  /** 'full' takes both columns, 'half' is default */
  width?: 'half' | 'full';
  /** Shown as helper text under the input */
  hint?: string;
  /** Validation regex; failure shows a generic message */
  pattern?: RegExp;
  patternMessage?: string;
  maxLength?: number;
}

export type DocType =
  | 'ktp' | 'npwp' | 'selfie_ktp' | 'sim'
  | 'company_npwp' | 'company_nib' | 'company_siup' | 'company_akta' | 'company_profile_pdf'
  | 'pic_ktp' | 'pic_npwp'
  | 'surat_penunjukan' | 'surat_penunjukan_insurer' | 'akta_kerjasama'
  | 'foto_profil';

export interface WizardDoc {
  key: DocType;
  label: string;
  required?: boolean;
  /** Shown under the card to explain what the doc is */
  hint?: string;
  /** Accepted MIME (passed to <input accept=…>) */
  accept?: string;
}

/* ──────────────────────────────────────────────────────────────────────────
   Reusable field defs (DRY — same field used by many roles)
────────────────────────────────────────────────────────────────────────── */
const FIELD = {
  name: {
    key: 'name', label: 'Nama lengkap', type: 'text', required: true,
    placeholder: 'Sesuai KTP', width: 'full', maxLength: 100,
  } as WizardField,
  email: {
    key: 'email', label: 'Email', type: 'email', required: true,
    placeholder: 'nama@domain.com',
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    patternMessage: 'Email ini belum lengkap. Contoh: nama@domain.com',
  } as WizardField,
  phone: {
    key: 'phone', label: 'Nomor HP', type: 'tel', required: true,
    placeholder: '08xxxxxxxxxx',
    pattern: /^(08|\+62|62)\d{7,13}$/,
    patternMessage: 'Nomor HP Indonesia (08… atau +62…)',
  } as WizardField,
  ktp: {
    key: 'ktp', label: 'NIK KTP', type: 'text', required: true,
    placeholder: '16 digit', maxLength: 16,
    pattern: /^\d{16}$/, patternMessage: 'NIK KTP 16 digit angka',
  } as WizardField,
  address: {
    key: 'address', label: 'Alamat tempat tinggal', type: 'textarea', required: true,
    width: 'full', maxLength: 250,
  } as WizardField,
  nip: {
    key: 'nip', label: 'Nomor pegawai', type: 'text', required: true,
    placeholder: 'Nomor pegawai di SurePath', maxLength: 32,
  } as WizardField,
  department: {
    key: 'department', label: 'Departemen', type: 'select', required: true,
    options: [
      { value: 'OPERATIONS', label: 'Operasional' },
      { value: 'FINANCE', label: 'Keuangan' },
      { value: 'SALES', label: 'Penjualan' },
      { value: 'MARKETING', label: 'Marketing' },
      { value: 'TECH', label: 'Teknologi' },
      { value: 'LEGAL', label: 'Hukum dan kepatuhan' },
      { value: 'SUPPORT', label: 'Bantuan pelanggan' },
    ],
  } as WizardField,
  bank_name: {
    key: 'bank_name', label: 'Bank', type: 'select', required: true,
    hint: 'Untuk pembayaran komisi',
    options: [
      { value: 'BCA', label: 'BCA' }, { value: 'MANDIRI', label: 'Mandiri' },
      { value: 'BNI', label: 'BNI' }, { value: 'BRI', label: 'BRI' },
      { value: 'CIMB', label: 'CIMB Niaga' }, { value: 'PERMATA', label: 'Permata' },
      { value: 'DANAMON', label: 'Danamon' }, { value: 'BTN', label: 'BTN' },
      { value: 'JAGO', label: 'Jago' }, { value: 'SEABANK', label: 'SeaBank' },
      { value: 'OTHER', label: 'Lainnya' },
    ],
  } as WizardField,
  bank_account_no: {
    key: 'bank_account_no', label: 'Nomor rekening', type: 'text', required: true,
    placeholder: 'Angka saja', pattern: /^\d{6,20}$/,
    patternMessage: '6 sampai 20 angka',
  } as WizardField,
  bank_account_name: {
    key: 'bank_account_name', label: 'Nama di rekening', type: 'text', required: true,
    placeholder: 'Harus sama dengan KTP', width: 'full',
  } as WizardField,
  npwp: {
    key: 'npwp', label: 'NPWP (opsional)', type: 'text',
    placeholder: '15/16 digit', maxLength: 16,
    pattern: /^(\d{15}|\d{16})$/, patternMessage: '15 atau 16 digit',
  } as WizardField,
  upline_code: {
    key: 'upline_code', label: 'Kode mitra atasan (opsional)', type: 'text',
    placeholder: 'SP-AGT-XXXX', maxLength: 32,
    hint: 'Kosongkan bila tidak ada mitra atasan',
  } as WizardField,
  approval_limit: {
    key: 'approval_limit', label: 'Batas persetujuan (Rp)', type: 'text', required: true,
    placeholder: 'Contoh: 10000000',
    pattern: /^\d+$/, patternMessage: 'Tulis angka saja, tanpa titik atau koma',
    hint: 'Nilai penarikan tertinggi yang boleh disetujui sendiri',
  } as WizardField,
  assigned_insurer: {
    key: 'assigned_insurer', label: 'Asuransi yang ditangani', type: 'text', required: true,
    placeholder: 'Nama perusahaan asuransi', width: 'full',
    hint: 'Perusahaan asuransi yang polisnya diproses orang ini',
  } as WizardField,

  // v2.18.6 — Admin Perusahaan Asuransi wajib ditautkan ke satu insurer
  // (dulu teks bebas yang dibuang saat simpan, sehingga akun tidak bisa
  // masuk Insurer App). Opsi diisi saat wizard dibuka.
  insurer_id: {
    key: 'insurer_id', label: 'Perusahaan asuransi', type: 'select', required: true,
    width: 'full',
    hint: 'Akun ini masuk ke Portal Asuransi milik asuransi yang dipilih, dengan kode dari email.',
  } as WizardField,

  /* ── B2B PIC fields ─────────────────────────────────────────────────── */
  pic_name: {
    key: 'pic_name', label: 'Nama penanggung jawab', type: 'text', required: true,
    placeholder: 'Person in charge', width: 'full',
  } as WizardField,
  pic_email: {
    key: 'pic_email', label: 'Email penanggung jawab', type: 'email', required: true,
    placeholder: 'pic@perusahaan.co.id',
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    patternMessage: 'Email ini belum lengkap. Contoh: nama@domain.com',
  } as WizardField,
  pic_phone: {
    key: 'pic_phone', label: 'Nomor HP penanggung jawab', type: 'tel', required: true,
    placeholder: '08xxxxxxxxxx',
  } as WizardField,
  pic_ktp: {
    key: 'pic_ktp', label: 'NIK penanggung jawab', type: 'text',
    placeholder: '16 digit', maxLength: 16,
    pattern: /^\d{16}$/, patternMessage: '16 digit angka',
  } as WizardField,
  company_name: {
    key: 'company_name', label: 'Nama perusahaan', type: 'text', required: true,
    placeholder: 'PT / CV …', width: 'full',
  } as WizardField,
  company_reg_no: {
    key: 'company_reg_no', label: 'NIB', type: 'text', required: true,
    placeholder: '13 digit NIB',
  } as WizardField,
  company_npwp: {
    key: 'company_npwp', label: 'NPWP perusahaan', type: 'text', required: true,
    placeholder: '15/16 digit',
    pattern: /^(\d{15}|\d{16})$/, patternMessage: '15 atau 16 digit',
  } as WizardField,
  company_industry: {
    key: 'company_industry', label: 'Bidang usaha', type: 'select', required: true,
    options: [
      { value: 'MULTIFINANCE', label: 'Multifinance' },
      { value: 'LEASING', label: 'Leasing' },
      { value: 'LOGISTICS', label: 'Logistik dan transportasi' },
      { value: 'TRADING', label: 'Perdagangan' },
      { value: 'MANUFACTURING', label: 'Manufaktur' },
      { value: 'CONSTRUCTION', label: 'Konstruksi' },
      { value: 'MINING', label: 'Pertambangan' },
      { value: 'AGRICULTURE', label: 'Pertanian' },
      { value: 'SERVICES', label: 'Jasa' },
      { value: 'OTHER', label: 'Lainnya' },
    ],
  } as WizardField,
  company_address: {
    key: 'company_address', label: 'Alamat perusahaan', type: 'textarea', required: true,
    width: 'full', maxLength: 300,
  } as WizardField,
} as const;

/* ──────────────────────────────────────────────────────────────────────────
   Per-role field matrix — order matters, it is the on-screen field order
────────────────────────────────────────────────────────────────────────── */
export const FIELD_MATRIX: Record<WizardRole, WizardField[]> = {
  AGENT: [
    FIELD.name, FIELD.email, FIELD.phone, FIELD.ktp, FIELD.address,
    FIELD.bank_name, FIELD.bank_account_no, FIELD.bank_account_name,
    FIELD.npwp, FIELD.upline_code,
  ],
  ADMIN: [
    FIELD.name, FIELD.email, FIELD.phone, FIELD.nip, FIELD.department,
  ],
  MASTER_ADMIN: [
    FIELD.name, FIELD.email, FIELD.phone, FIELD.nip, FIELD.department,
  ],
  FINANCE: [
    FIELD.name, FIELD.email, FIELD.phone, FIELD.nip, FIELD.department, FIELD.approval_limit,
  ],
  FINANCE_MANAGER: [
    FIELD.name, FIELD.email, FIELD.phone, FIELD.nip, FIELD.department, FIELD.approval_limit,
  ],
  FINANCE_DIRECTOR: [
    FIELD.name, FIELD.email, FIELD.phone, FIELD.nip, FIELD.department, FIELD.approval_limit,
  ],
  OPERATOR: [
    FIELD.name, FIELD.email, FIELD.phone, FIELD.nip, FIELD.assigned_insurer,
  ],
  INSURANCE_ADMIN: [
    FIELD.name, FIELD.email, FIELD.phone, FIELD.nip, FIELD.insurer_id,
  ],
  B2B_CLIENT: [
    FIELD.company_name, FIELD.company_reg_no, FIELD.company_npwp,
    FIELD.company_industry, FIELD.company_address,
    FIELD.pic_name, FIELD.pic_email, FIELD.pic_phone, FIELD.pic_ktp,
  ],
};

/* ──────────────────────────────────────────────────────────────────────────
   Per-role document matrix. Required docs must be uploaded (or admin
   explicitly skips with "lengkapi nanti"); optional docs can be deferred.
────────────────────────────────────────────────────────────────────────── */
const DOC = {
  ktp: {
    key: 'ktp', label: 'KTP', required: true,
    hint: 'Foto KTP yang jelas. Wajah dan tulisannya terbaca.',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
  } as WizardDoc,
  npwp: {
    key: 'npwp', label: 'NPWP', required: true,
    hint: 'Kartu NPWP atau surat keterangan',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
  } as WizardDoc,
  selfie_ktp: {
    key: 'selfie_ktp', label: 'Selfie dengan KTP (opsional)',
    hint: 'Foto memegang KTP di samping wajah',
    accept: 'image/jpeg,image/png,image/webp',
  } as WizardDoc,
  sim: {
    key: 'sim', label: 'SIM (opsional)',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
  } as WizardDoc,
  foto_profil: {
    key: 'foto_profil', label: 'Foto profil (opsional)',
    accept: 'image/jpeg,image/png,image/webp',
  } as WizardDoc,
  surat_penunjukan: {
    key: 'surat_penunjukan', label: 'Surat penunjukan (opsional)',
    hint: 'Surat tugas dari HR atau pimpinan',
    accept: 'application/pdf,image/jpeg,image/png',
  } as WizardDoc,
  surat_penunjukan_insurer: {
    key: 'surat_penunjukan_insurer', label: 'Surat penunjukan dari asuransi', required: true,
    hint: 'Surat tugas untuk mewakili perusahaan asuransinya',
    accept: 'application/pdf,image/jpeg,image/png',
  } as WizardDoc,
  /* B2B */
  company_npwp: {
    key: 'company_npwp', label: 'NPWP perusahaan', required: true,
    hint: 'NPWP atas nama perusahaan',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
  } as WizardDoc,
  company_nib: {
    key: 'company_nib', label: 'NIB atau SIUP', required: true,
    hint: 'Nomor Induk Berusaha atau SIUP',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
  } as WizardDoc,
  pic_ktp: {
    key: 'pic_ktp', label: 'KTP penanggung jawab', required: true,
    hint: 'KTP orang yang mewakili perusahaan',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
  } as WizardDoc,
  company_akta: {
    key: 'company_akta', label: 'Akta pendirian (opsional)',
    hint: 'Akta pendirian dan perubahan terakhirnya',
    accept: 'application/pdf',
  } as WizardDoc,
  company_profile_pdf: {
    key: 'company_profile_pdf', label: 'Profil perusahaan, PDF (opsional)',
    accept: 'application/pdf',
  } as WizardDoc,
  pic_npwp: {
    key: 'pic_npwp', label: 'NPWP penanggung jawab (opsional)',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
  } as WizardDoc,
  akta_kerjasama: {
    key: 'akta_kerjasama', label: 'Perjanjian kerja sama (opsional)',
    hint: 'Perjanjian keagenan yang sudah ditandatangani',
    accept: 'application/pdf',
  } as WizardDoc,
};

export const DOC_MATRIX: Record<WizardRole, WizardDoc[]> = {
  AGENT: [DOC.ktp, DOC.npwp, DOC.selfie_ktp, DOC.sim, DOC.akta_kerjasama],
  ADMIN: [DOC.ktp, DOC.foto_profil],
  MASTER_ADMIN: [DOC.ktp, DOC.foto_profil],
  FINANCE: [DOC.ktp, DOC.surat_penunjukan],
  FINANCE_MANAGER: [DOC.ktp, DOC.surat_penunjukan],
  FINANCE_DIRECTOR: [DOC.ktp, DOC.surat_penunjukan],
  OPERATOR: [DOC.ktp],
  INSURANCE_ADMIN: [DOC.ktp, DOC.surat_penunjukan_insurer],
  B2B_CLIENT: [DOC.company_npwp, DOC.company_nib, DOC.pic_ktp, DOC.company_akta, DOC.company_profile_pdf, DOC.pic_npwp],
};

/* ──────────────────────────────────────────────────────────────────────────
   Role display metadata — icon ids match ModuleIcon keys, description
   explains what the account will do.
────────────────────────────────────────────────────────────────────────── */
export interface RoleMeta {
  label: string;
  description: string;
  iconId: string;
  /** Visual accent on the role card */
  accent: string;
  /** Portal the role will end up in */
  portal: string;
  /** Which backend action creates this user */
  createAction: 'admin_create_mitra' | 'admin_create_internal_user' | 'admin_create_b2b_user';
  /** Only these caller roles can create this role */
  requiredCallerRoles: string[];
  /** Whether a "set manual password" mode is available (MASTER_ADMIN only) */
  canSetManualPassword: boolean;
}

export const ROLE_META: Record<WizardRole, RoleMeta> = {
  AGENT: {
    label: 'Mitra',
    description: 'Menjual polis dan menerima komisi. Perlu KTP dan nomor rekening.',
    iconId: 'agents',
    accent: '#2B8040',
    portal: 'Agent App',
    createAction: 'admin_create_mitra',
    requiredCallerRoles: ['ADMIN', 'MASTER_ADMIN'],
    canSetManualPassword: true,
  },
  MASTER_ADMIN: {
    label: 'Master Admin',
    description: 'Bisa membuka dan mengubah semuanya.',
    iconId: 'security', accent: '#7C3AED', portal: 'Dashboard Admin',
    createAction: 'admin_create_internal_user',
    requiredCallerRoles: ['MASTER_ADMIN'],
    canSetManualPassword: true,
  },
  ADMIN: {
    label: 'Admin',
    description: 'Mengurus pekerjaan harian, tanpa pengaturan yang sensitif.',
    iconId: 'user_mgmt', accent: '#57357A', portal: 'Dashboard Admin',
    createAction: 'admin_create_internal_user',
    requiredCallerRoles: ['MASTER_ADMIN'],
    canSetManualPassword: true,
  },
  FINANCE: {
    label: 'Staf keuangan',
    description: 'Persetujuan pertama untuk penarikan, dan memeriksa pembayaran.',
    iconId: 'withdrawals', accent: '#14776B', portal: 'Dashboard Admin',
    createAction: 'admin_create_internal_user',
    requiredCallerRoles: ['ADMIN', 'MASTER_ADMIN'],
    canSetManualPassword: true,
  },
  FINANCE_MANAGER: {
    label: 'Manajer keuangan',
    description: 'Persetujuan kedua untuk penarikan mulai Rp 10 juta.',
    iconId: 'withdrawals', accent: '#115F57', portal: 'Dashboard Admin',
    createAction: 'admin_create_internal_user',
    requiredCallerRoles: ['ADMIN', 'MASTER_ADMIN'],
    canSetManualPassword: true,
  },
  FINANCE_DIRECTOR: {
    label: 'Direktur keuangan',
    description: 'Persetujuan terakhir untuk penarikan mulai Rp 25 juta.',
    iconId: 'withdrawals', accent: '#0F4C46', portal: 'Dashboard Admin',
    createAction: 'admin_create_internal_user',
    requiredCallerRoles: ['MASTER_ADMIN'],
    canSetManualPassword: true,
  },
  OPERATOR: {
    label: 'Operator',
    description: 'Memeriksa order, klaim, dan mitra di Admin, tanpa akses ke keuangan.',
    iconId: 'ops_console', accent: '#F59E0B', portal: 'Dashboard Admin',
    createAction: 'admin_create_internal_user',
    requiredCallerRoles: ['ADMIN', 'MASTER_ADMIN'],
    canSetManualPassword: true,
  },
  INSURANCE_ADMIN: {
    label: 'Admin asuransi',
    description: 'Mewakili satu perusahaan asuransi dan mengurus polisnya.',
    iconId: 'insurers', accent: '#DB2777', portal: 'Portal Asuransi',
    createAction: 'admin_create_internal_user',
    requiredCallerRoles: ['ADMIN', 'MASTER_ADMIN'],
    canSetManualPassword: true,
  },
  B2B_CLIENT: {
    label: 'Klien B2B',
    description: 'Perusahaan yang mengasuransikan armada atau karyawannya.',
    iconId: 'b2b', accent: '#9333EA', portal: 'Dashboard B2B',
    createAction: 'admin_create_b2b_user',
    requiredCallerRoles: ['ADMIN', 'MASTER_ADMIN'],
    canSetManualPassword: true,
  },
};

/** Filter role list for a given caller role. */
export function rolesAvailableFor(callerRole: string | undefined | null): WizardRole[] {
  const all: WizardRole[] = [
    'AGENT', 'B2B_CLIENT',
    'OPERATOR', 'INSURANCE_ADMIN',
    'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR',
    'ADMIN', 'MASTER_ADMIN',
  ];
  return all.filter(r => ROLE_META[r].requiredCallerRoles.includes(callerRole ?? ''));
}
