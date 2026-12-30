# SurePath Icon System — Admin Audit & Asset Coverage

Status: implementation notes for the Admin Icon Manager and shared portal icons.

> Pembagian tugas tiap keluarga ikon (kertas, Kristal, Lucide) ada di [`docs/DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) §7. Sejak v2.80.0 menu dan ubin memakai ikon kertas; Kristal tinggal untuk ikon garis dan cadangan.

## v2.62.0 — satu set ikon Kristal untuk semua portal

Keputusan owner (23 Des 2026): ikon custom dipasang khususnya di Agent App, Portal B2B, Portal Asuransi dan Admin, dengan satu gaya yang konsisten. Sampel 8 ikon ditunjukkan dulu (light dan dark, dok Agent, menu samping, uji ukuran 16 sampai 28px) sebelum set penuh.

- **Satu keluarga:** semua ikon modul/menu memakai keluarga **Kristal** (`components/shared/glass/GlassIcons.tsx`): 49 gambar buatan sendiri, grid 24, garis 1,75, ujung membulat, satu bidang faset `currentColor` 14%. 21 gambar dari v2.57.0 tetap, 28 gambar baru (komisi, notifikasi, jaringan, mobil, asuransi mobil, motor, perpanjangan, Pathy, percakapan, email, tarik dana, peringkat, orang, produk, gawai, perlindungan diri, perjalanan, kesehatan, endorsement, pesanan, rate, perusahaan asuransi, dashboard, website, gambar, keamanan, pengaturan, struk).
- **Pemetaan per arti:** `KRISTAL_BY_ID` di `components/shared/glass/KristalIcon.tsx` memetakan setiap ID Icon Manager dan setiap id menu Admin ke satu gambar. Uji `services/__tests__/kristalIcons.test.tsx` gagal bila ID Icon Manager baru ditambahkan tanpa gambar.
- **Dua tampilan dari gambar yang sama:** `KristalIcon` (garis satu warna, mengikuti teks) untuk Admin, B2B, Portal Asuransi, tab bar portal dan ikon modul Agent App; `KristalTile` (gambar di atas ubin hijau logo yang berkilau, `src/styles/sp-kristal.css`) sebagai pengganti pelat ilustrasi "Aureate Emerald" di `ManagedPortalIcon`, `PathyNavIcon` dan pratinjau Icon Manager.
- **Agent App:** `AgIcon` menggambar ikon modul (beranda, polis, dompet, komisi, klien, klaim, jaringan, peringkat, Pathy, produk, dll.) dari Kristal (`AG_KRISTAL`). Ikon kontrol (chevron, tutup, cari, tambah, tema, salin, dll.) tetap gambar "Jalur". Dok bawah tetap memakai pil aktifnya sendiri.
- **Admin:** mode ikon "line" (`iconStyle.tsx`) memakai Kristal untuk setiap id yang dikenal; Lucide hanya cadangan.
- **Unggahan admin tetap menang** di semua tempat (ManagedPortalIcon, AgIcon, PathyNavIcon).
- `SurePathPremiumIcon` dan `SurePathBrandIcon` tidak lagi dipakai sebagai cadangan ikon menu; `RoleScene` dan ilustrasi lain di dalamnya tetap.

### Sumber dan lisensi

Semua path digambar sendiri untuk SurePath. Tidak ada path yang disalin dari Lucide, Heroicons, Phosphor, Material atau set lain, dan logo tidak digambar ulang. Dua proyek dipakai sebagai rujukan cara kerja saja, tanpa kode yang disalin dan tanpa dependensi baru. Lisensi dibaca dari file LICENSE di repo masing-masing pada 23 Des 2026:

| Proyek | Lisensi | Dipakai untuk |
|---|---|---|
| [sergiobanhos/generate-icons](https://github.com/sergiobanhos/generate-icons) | MIT, (c) 2026 Sergio Banhos | Metode: baca token desain, tulis aturan gaya, tunjukkan 6 sampai 8 sampel di UI nyata, baru gambar set penuh. |
| [pqoqubbw/icons](https://github.com/pqoqubbw/icons) | MIT, (c) 2024-2026 pqoqubbw | Inspirasi gerak hover (ikon membesar sedikit, faset berkilau sekali). Kode animasi ditulis sendiri di `sp-kristal.css`, menghormati `prefers-reduced-motion`. |

## Findings from the current implementation

1. `PortalIconManager` has 48 managed IDs, four SVG styles (Studio, Orbit, Bold, Illustrative), upload overrides, and a 12-item sketch PNG library.
2. `services/portalIcons.ts` persists custom icon URLs and style choices in the CMS `app_icons` section. This means a custom upload is shared configuration, not an isolated preview.
3. `SurePathIcon.tsx` chooses artwork through ordered substring matching. Similar words can collide: for example `policy_orders` can hit policy/document branches while `quotes`, `new`, and `submissions` can accidentally reuse one drawing despite different meanings.
4. `ManagedPortalIcon.tsx` previously rendered an uploaded image with no image-error fallback. A stale/deleted storage URL could leave a blank icon.
5. The sketch library crops a 4x3 sprite to 12 icons; it is a starter library, not complete coverage for all 48 managed IDs.

## Fix applied in this branch

- Added an explicit managed-ID-to-artwork map for all 48 Icon Manager IDs, so fallback artwork selection is semantic rather than inferred from substrings.
- Added broken custom-image handling: when an uploaded URL fails, the component falls back to the built-in SVG artwork. Upload keys remain unchanged so existing CMS configuration stays compatible.
- Reset the failed-image state when an admin changes the configured URL, allowing a newly uploaded icon to display normally.

## Canonical managed icon inventory

| Group | IDs |
|---|---|
| Navigation | home, dashboard, policy, quotes, profile, notifications |
| Relations | clients, users, agents, insurers, b2b, user_mgmt |
| Operations | claims, claims_admin, approvals, payments, withdraw, withdrawals, transactions, activity_log |
| Finance | commission, commission_ledger, financial, analytics, reports, inventory |
| Products & content | documents, product_config, policy_orders, endorsements, vehicle_pricelist, ojk_rates, website_editor, tier_promo |
| AI & system | pathy, ai_admin, ai_finance, pathy_logs, ops_console, security, settings, system |
| Insurance products | product, car_protection, travel_safe, personal_safety, item_shield, family_health |

## Asset direction

- Brand palette: SurePath emerald/green, mint and lime; orange is a restrained accent, not a competing primary color.
- Use SVG for core navigation and functional icons: crisp at all sizes, small payload, and accessible fallback.
- Use transparent PNG/WebP only for richer character/illustration artwork; avoid putting text in icons.
- Keep the official SurePath logo as the supplied original asset. Do not redraw or approximate the logo.
- Each navigation concept should have a distinguishable silhouette at 20–28 px. Decorative details must not obscure recognition at small sizes.
- Maintain light/dark preview, 1x/2x rendering checks, upload validation, explicit save/error state, and reset-to-default.

## Verification checklist before production

- [ ] TypeScript and ESLint pass.
- [ ] Broken custom icon URL falls back to built-in SVG in every portal.
- [ ] Admin preview matches customer, agent, operator, insurer and B2B navigation usage.
- [ ] Upload, change style, and reset survive refresh (CMS persistence).
- [ ] Mobile navigation checked at 20–24 px; desktop sidebar checked at 24–28 px.
- [ ] Test storage permissions and confirm image URLs are public/signed as intended.
- [ ] Verify PWA cache/update behavior after icon changes.

## Important limitation

The mapping and fallback patch improves all current managed IDs, but it does not magically create 48 unique custom raster illustrations. The current SVG artwork library still has a smaller set of base compositions. New unique illustrations should be added deliberately and reviewed at actual navigation size before replacing existing artwork.
