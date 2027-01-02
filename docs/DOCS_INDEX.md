# SurePath — Indeks Dokumen

> Peta navigasi dokumen `docs/`. Deskripsi
> diturunkan dari judul/konten berkas — bukan klaim baru. Untuk *cara kerja*
> sehari-hari (workflow + mini-plan per bagian), mulai dari
> [`PLAYBOOK.md`](PLAYBOOK.md). Aturan induk proyek: `AGENTS.md` (root).

## Entry point (mulai dari sini)

| Dokumen | Kapan dibaca |
|---|---|
| `../AGENTS.md` | Aturan kerja, guardrail, siklus rilis — WAJIB untuk semua kontributor |
| [`../product.md`](../product.md) | **Guideline produk di root** — visi, pengguna, peran, journey, ruang lingkup, acceptance criteria, aturan anti-rekayasa (anti-invention) |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | **Satu sumber desain** untuk semua tampilan: aplikasi, dashboard, layar masuk, website, email, kartu ucapan, PDF, dan deck |
| [`../design.md`](../design.md) | Ringkasan desain satu halaman, aturan tema, dan daftar utang desain |
| [PLAYBOOK.md](PLAYBOOK.md) | Workflow operasional + mini-plan per bagian (rilis, tema, portal, edge, testing, deploy) |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Bentuk sistem secara umum |
| [TECHNICAL_SPEC.md](TECHNICAL_SPEC.md) | Spesifikasi teknis rinci |
| [PRD.md](PRD.md) | Kebutuhan produk |
| [PRODUCT_TECHNICAL_BLUEPRINT.md](PRODUCT_TECHNICAL_BLUEPRINT.md) | Peta produk, portal, arsitektur, aturan bisnis dan NFR terkini |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Cara deploy ke tiap target |
| [ROADMAP.md](ROADMAP.md) | Arah perkembangan fitur |
| [HANDOVER.md](HANDOVER.md) | Onboarding sesi/penyerahan baru |
| [PROJECT_RECALL.md](PROJECT_RECALL.md) | Rekap konteks proyek untuk memulihkan ingatan |
| [CHANGELOG.md](CHANGELOG.md) | Riwayat rilis per versi |

## Arsitektur & spesifikasi

| Dokumen | Isi |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Arsitektur aplikasi & portal |
| [TECHNICAL_SPEC.md](TECHNICAL_SPEC.md) | Spesifikasi teknis implementasi |
| [CMS_ARCHITECTURE.md](CMS_ARCHITECTURE.md) | Arsitektur CMS Admin |
| [DATA_GATEWAY.md](DATA_GATEWAY.md) | Pola edge `data-gateway` (akses data service_role) |
| [DATABASE_STATE.md](DATABASE_STATE.md) | Keadaan skema/tabel Supabase saat ini |
| [DATABASE_PROTECTION.md](DATABASE_PROTECTION.md) | Aturan perlindungan database (RLS, deny-all, migrasi) |
| [JEJAK.md](JEJAK.md) | Jejak aktivitas: apa yang dicatat, segel, lama simpan, dan cara menambah kejadian |
| [AUTH_FLOW.md](AUTH_FLOW.md) | Alur autentikasi & verifikasi (OTP) |
| [API_REFERENCE.md](API_REFERENCE.md) | Referensi API/edge function |
| [APP_FLOWCHART.md](APP_FLOWCHART.md) | Diagram alur layar |
| [USER_JOURNEYS_AND_FLOWS.md](USER_JOURNEYS_AND_FLOWS.md) | Journey, screen flow, state transition dan failure path lintas portal |
| [FUNCTIONAL_CATALOG.md](FUNCTIONAL_CATALOG.md) | Katalog fungsi, modul, integrasi, API boundary dan checklist engineering |
| [SCREEN_SPECIFICATION.md](SCREEN_SPECIFICATION.md) | Inventaris layar, interaksi, field, states, role dan batas akses |
| [STATE_MACHINES.md](STATE_MACHINES.md) | Lifecycle dan aturan transisi order, payment, claim, insurer, wallet dan B2B |
| [PRIORITIZED_PRODUCT_BACKLOG.md](PRIORITIZED_PRODUCT_BACKLOG.md) | Urutan P0–P3, acceptance evidence, capacity gate dan work package template |\n| [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) | Matriks role, credential boundary, insurer/B2B scope, dan gap verifikasi akses berbasis source |\n| [API_CONTRACT_CATALOG.md](API_CONTRACT_CATALOG.md) | Gateway envelope, kelas autentikasi, peta domain handler, contoh kontrak dan gap menuju typed API spec |
| [DATABASE_DATA_DICTIONARY.md](DATABASE_DATA_DICTIONARY.md) | Kamus tabel/kolom terkonfirmasi dari migrasi, relasi, aturan akses dan gap schema parity |
| [PLATFORM_DOCS.md](PLATFORM_DOCS.md) | Catatan per platform (PWA/Android/Capacitor) |
| [SEO.md](SEO.md) | strategi & implementasi SEO |
| [SECURITY_LAYERING.md](SECURITY_LAYERING.md) | Lapisan keamanan (edge/frontend/db) |
| [SURVEY_PHOTO_SCORING.md](SURVEY_PHOTO_SCORING.md) | Skor foto survei: tabel poin tetap, ambang 80, panduan Pathy, batasan |
| [SECURITY_POLICY.md](SECURITY_POLICY.md) | Kebijakan keamanan proyek |
| [COMPLIANCE_SECURITY.md](COMPLIANCE_SECURITY.md) | 40 hal hukum & keamanan: status, bukti, keputusan yang ditunggu |

## Desain & UI/UX

| Dokumen | Isi |
|---|---|
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | **Mulai dari sini.** Prinsip, warna, huruf, ikon, foto, gerak, komponen, keadaan layar, aksesibilitas, suara tulisan, dan satu bab untuk tiap permukaan |
| [design/AGENT_APP_STANDARD.md](design/AGENT_APP_STANDARD.md) | Bab rinci Apps Mitra: syarat minimum, urutan Beranda, dan aturan tiap rilis |
| [EMAIL_DESIGN.md](EMAIL_DESIGN.md) | Bab rinci email: sepuluh desain, cara mengganti isi dan ilustrasi |
| [ICON_SYSTEM_AUDIT.md](ICON_SYSTEM_AUDIT.md) | Ikon Kristal, pemetaan, Icon Manager, dan sumber rujukannya |
| [DESIGN_SKILLS.md](DESIGN_SKILLS.md) | Skill desain yang terpasang dan kapan dipakai |
| [`../public/art/LICENSE.md`](../public/art/LICENSE.md) | Asal dan lisensi setiap gambar |

Arsip desain, jangan dipakai untuk pekerjaan baru (penggantinya di DESIGN_SYSTEM.md §28):
[v1](DESIGN_SYSTEM_v1_2026-06.md) · [Master UI](SUREPATH_MASTER_UI_SYSTEM.md) · [Kaca Pagi](AGENT_UI_KIT.md) · [Terrace](design/AGENT_VISUAL_REFRESH.md) · [Living Terrace](design/LIVING_TERRACE.md) · [Dashboard v2.16](design/DASHBOARD_VISUAL_REFRESH.md) · [Modernisasi lintas portal](CROSS_PORTAL_VISUAL_MODERNIZATION.md) · [Redesign Okt](UI_REDESIGN_2026-10.md) · [Agent-first Okt](UI_UX_REDESIGN_AGENT_FIRST_2026.md) · [Audit UI 13 Okt](UI_UX_AUDIT_2026-10-13.md) · [Audit navigasi 16 Okt](PORTAL_NAVIGATION_AUDIT_2026-10-16.md) · [Operator Okt](OPERATOR_APP_REDESIGN.md) · [Admin 2.0](ADMIN_PORTAL_2.0_PLAN.md) · [Log revamp](APP_REVAMP_EXECUTION.md)

## Audit & insiden

| Dokumen | Isi |
|---|---|
| [AUDIT_2026-10-28_v2.7.14.md](AUDIT_2026-10-28_v2.7.14.md) | **TERBARU** — audit statis v2.7.14: 3 P1 (injeksi `.or()`, `/api/*` tanpa auth, `camera=()` vercel.json) + P2/P3 + skor health |
| [AUDIT_2026-07-06.md](AUDIT_2026-07-06.md) | Audit 6 Jul |
| [FINAL_AUDIT_v1.23.0.md](FINAL_AUDIT_v1.23.0.md) | Audit final v1.23.0 |
| [RE_AUDIT_v1.26.0.md](RE_AUDIT_v1.26.0.md) | Audit ulang v1.26.0 |
| [INSURER_AUDIT_v1.22.0.md](INSURER_AUDIT_v1.22.0.md) | Audit portal insurer v1.22.0 |
| [OPERATOR_PENTEST_v1.18.0.md](OPERATOR_PENTEST_v1.18.0.md) | Pentest app operator v1.18.0 |
| [INCIDENT_2026-10-21_data-gateway.md](INCIDENT_2026-10-21_data-gateway.md) | Insiden data-gateway telat deploy (asal guard deploy edge) |
| [REMEDIATION_CHECKLIST.md](REMEDIATION_CHECKLIST.md) | Checklist remediasi menyeluruh |
| [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) | Kesiapan produksi |
| docs/security/SECURITY_ENGINEERING_PLAN.md | Rencana engineering keamanan |
| docs/security/RUFLO_AGENT_POC.md | POC agent RUFLO |

## Fitur & modul

| Dokumen | Isi |
|---|---|
| [PATHY_AGENT.md](PATHY_AGENT.md) | Asisten AI Pathy (kartu, briefing, TTS) |
| [PORTAL_NASABAH.md](PORTAL_NASABAH.md) | Portal nasabah yang ditutup sementara: satu setelan untuk membuka lagi |
| [EMAIL_SETUP.md](EMAIL_SETUP.md) | Pengiriman dan penerimaan email lewat Resend |
| [PATHY_EVOLUTION_PLAN.md](PATHY_EVOLUTION_PLAN.md) | Rencana evolusi Pathy (P1–P4) |
| [INSURER_CMS_PLAN.md](INSURER_CMS_PLAN.md) | Rencana CMS insurer |
| [REGISTRATION_VERIFICATION_PLAN.md](REGISTRATION_VERIFICATION_PLAN.md) | Rencana verifikasi registrasi (OTP/Magic link) |
| [TROUBLESHOOTING_AUTH.md](TROUBLESHOOTING_AUTH.md) | Panduan diagnostik auth |

## Financing (fase 1–6)

| Dokumen | Isi |
|---|---|
| [FINANCING_PHASE1_OPERATIONS.md](FINANCING_PHASE1_OPERATIONS.md) | Operasi financing dasar |
| [FINANCING_PHASE2_CREDIT_DECISIONING.md](FINANCING_PHASE2_CREDIT_DECISIONING.md) | Keputusan kredit |
| [FINANCING_PHASE3_PARTNER_ADAPTERS.md](FINANCING_PHASE3_PARTNER_ADAPTERS.md) | Adapter mitra |
| [FINANCING_PHASE4_LOAN_OPERATIONS.md](FINANCING_PHASE4_LOAN_OPERATIONS.md) | Operasi pinjaman |
| [FINANCING_PHASE5_SERVICING_LEDGER.md](FINANCING_PHASE5_SERVICING_LEDGER.md) | Servicing & ledger |
| [FINANCING_PHASE6_BANK_RECONCILIATION.md](FINANCING_PHASE6_BANK_RECONCILIATION.md) | Rekonsiliasi bank |

## Rencana & pertumbuhan

| Dokumen | Isi |
|---|---|
| [ROADMAP.md](ROADMAP.md) | Roadmap proyek |
| [SERIES_B_PRODUCT_ROADMAP.md](SERIES_B_PRODUCT_ROADMAP.md) | Roadmap produk skenario Series B |
| [MARKETING_CRM_PLAN.md](MARKETING_CRM_PLAN.md) | Rencana CRM pemasaran |
| [marketing-growth-plan.md](marketing-growth-plan.md) | Rencana pertumbuhan pemasaran |
| docs/engineering/SUREPATH_PRODUCT_CMS_UPGRADE_AUDIT_2026-10-17.md | Audit upgrade CMS produk 17 Okt |
| docs/engineering/ecc-adoption.md | Catatan adopsi ECC |

## Distribusi & playbook platform

| Dokumen | Isi |
|---|---|
| [STORE_RELEASE.md](STORE_RELEASE.md) | Kesiapan & langkah listing Google Play dan App Store |
| docs/play-store-aso.md | Catatan ASO (App Store Optimization) |

Catatan: deskripsi di atas diturunkan dari judul berkas; bila isi berkas
berubah, mutakhirkan baris terkait. Dokumen baru WAJIB didaftarkan di sini dan
diberi lokasi pas salah satu kelompok di atas.
