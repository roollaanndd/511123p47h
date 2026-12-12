/** @type {import('tailwindcss').Config} */
// ── Palet tanpa biru (aturan owner 10 & 12 Des 2026) ─────────────────────────
// Aplikasi SurePath tidak memakai biru, dan abu-abu tidak boleh kebiruan.
// Tailwind bawaan punya `slate`/`gray`/`zinc` yang bernuansa biru serta
// `blue`/`sky`/`cyan`/`indigo`. Di sini nama-nama itu DIALIHKAN di tingkat sistem:
//   - slate/gray/zinc  → neutral (abu netral; neutral-700 = #404040 = charcoal logo)
//   - blue/sky/cyan    → jade (hijau-toska, hue ±170°) — dipakai untuk status "info"
//   - indigo/violet    → plum (ungu) — pemisah kategori di grafik
// Sehingga ±400 kelas lama langsung patuh tanpa sentuhan per file. Kode BARU
// wajib memakai nama aslinya (`jade-*`, `plum-*`, `neutral-*`, `brand-*`);
// `scripts/check-design-polish.mjs` menolak bertambahnya nama lama.
// Panduan: docs/DESIGN_SYSTEM.md §12.
const twColors = require('tailwindcss/colors');
const jade = {
  50: '#EEF8F6', 100: '#D3EFEA', 200: '#A8DED5', 300: '#73C6B9', 400: '#3FA898',
  500: '#1F8F80', 600: '#14776B', 700: '#115F57', 800: '#0F4C46', 900: '#0C3D39', 950: '#062523',
};
const plum = {
  50: '#F6F1FA', 100: '#EADFF4', 200: '#D5BFE9', 300: '#B898D8', 400: '#9A70C4',
  500: '#8155AE', 600: '#6B4296', 700: '#57357A', 800: '#452B61', 900: '#36224C', 950: '#21142F',
};
const neutral = twColors.neutral;
// Logo greens as a static scale (same stops as --spc-brand-*, plus 950) so
// the many existing `emerald-*` classes render in the logo's own hue instead
// of Tailwind's minty #10b981. Owner rule 12 Dec 2026: colours from the logo.
const forest = {
  50: '#F2F8EE', 100: '#E1F0D6', 200: '#C3E2AC', 300: '#9FCF78', 400: '#7DB843',
  500: '#4E9A3A', 600: '#2B8040', 700: '#187038', 800: '#135A2D', 900: '#0F4724', 950: '#0A2E18',
};
// Bayangan lembut & menyebar (aturan polish #1): satu lapisan dekat yang sangat
// tipis + satu lapisan jauh yang lebar. Warna netral (bukan hitam pekat, bukan
// hijau) — warna `shadow-<warna>` tetap menimpa warnanya (aturan #19).
const soft = (a, b) => `${a}, ${b}`;
module.exports = {
  content: [
    './index.html',
    './index.tsx',
    './App.tsx',
    './src/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './services/**/*.{js,ts,jsx,tsx}',
    './types/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontSize: {
        // The typography floor. 765 text nodes were set below 11px with
        // arbitrary values — text-[10px] down to text-[7px] — which is below
        // what is comfortably readable on a phone, and arbitrary values mean
        // the floor cannot be enforced or moved in one place.
        //
        // `2xs` is that one place: 11px, the smallest size any text meant to be
        // READ may use. Tailwind's own scale starts at text-xs (12px), so this
        // sits one step below it rather than forcing every caption up 20%.
        //
        // Not covered by this: the numerals inside fixed-size count badges
        // (a `1` in a 14px dot). Those are glyphs in a shape, not text to read,
        // and raising them overflows the dot. They keep their arbitrary value
        // until the portal passes give them a primitive of their own.
        '2xs': ['0.6875rem', { lineHeight: '1.45' }],
      // The one sanctioned exception to the 11px floor: a numeral inside a
      // fixed-size count badge (a `1` inside a 14px dot). It is a glyph in a
      // shape, not text to read, and 11px overflows the dot. v2.6.13 recorded
      // these as needing a primitive rather than an exemption comment — this
      // is that primitive, so the size lives in one place like every other.
      'badge': ['0.55rem', { lineHeight: '1' }],
      },
      // Layar penuh memakai small viewport height (aturan polish #18): di HP,
      // 100vh lebih tinggi dari layar saat bilah alamat tampil, sehingga tombol
      // bawah tertutup. Fallback 100vh untuk WebView lama ada di styles.css.
      height: { screen: '100svh' },
      minHeight: { screen: '100svh' },
      maxHeight: { screen: '100svh' },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
        sora: ['Sora', 'sans-serif'],
      },
      // `text-ds-green` resolves to the darkened text token while every other
      // ds-green utility (bg-, border-, ring-, from-) keeps the fill colour.
      // Tailwind merges this over `colors` for the text-* utilities only.
      textColor: {
        'ds-green': 'var(--ds-green-text)',
        'ds-amber': 'var(--ds-amber-text)',
        // For green text on an always-dark surface, which never flips theme.
        'ds-green-on-dark': 'var(--ds-green-on-dark)',
        // Label sitting ON a primary-green fill.
        'ds-on-green': 'var(--ds-on-green)',
        // Amber text on an always-dark surface, same reason as ds-green-on-dark.
        'ds-amber-on-dark': 'var(--ds-amber-on-dark)',
      },
      colors: {
        jade, plum,
        forest, emerald: forest,
        blue: jade, sky: jade, cyan: jade,
        indigo: plum, violet: plum,
        gray: neutral, zinc: neutral,
        // SurePath Clear (design system v3, docs/DESIGN_SYSTEM.md): the logo
        // green, driven by CSS variables in src/styles/sp-clear.css so alpha
        // modifiers work (bg-brand-500/10). 700 = logo forest green (primary).
        brand: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map(n => [n, `rgb(var(--spc-brand-${n}) / <alpha-value>)`]),
        ),
        'hero-bg':      'hsl(0 0% 8%)',
        'nav-button':   'hsl(0 0% 18%)',
        'lp-bg':        'hsl(0 0% 10%)',
        'lp-fg':        'hsl(0 0% 96%)',
        'lp-primary':   'hsl(119 99% 46%)',
        'lp-primary-fg':'hsl(0 0% 4%)',
        'lp-muted':     'hsl(0 0% 16%)',
        'lp-muted-fg':  'hsl(0 0% 60%)',
        'lp-border':    'hsl(0 0% 20%)',
        primary: {
          50:  '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
        },
        // Dulu biru; kini jade (lihat catatan di atas).
        'sp-blue': { 400: jade[400], 500: jade[500], 600: jade[600], 900: jade[900] },
        'sp-amber': {
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
        },
        'sp-orange': {
          50:  '#FFF7ED',
          100: '#FFEDD5',
          200: '#FED7AA',
          300: '#FDBA74',
          400: '#FB923C',
          500: '#F97316',
          600: '#EA580C',
          700: '#C2410C',
          900: '#7C2D12',
        },
        slate: neutral,
        // ── SurePath Design System v2 ─────────────────────────────────────────
        // Colors use CSS variables — dark mode switches automatically via .dark class
        // Backgrounds
        'ds-bg':         'var(--ds-bg)',
        'ds-card':       'var(--ds-card)',
        'ds-card2':      'var(--ds-card2)',
        'ds-border':     'var(--ds-border)',
        // Primary — vibrant emerald (same in light/dark)
        // NOTE: `text-ds-green` does NOT resolve to this; see textColor below.
        'ds-green':      'var(--ds-green)',
        'ds-green-dk':   'var(--ds-green-dk)',
        'ds-green-tint': 'var(--ds-green-tint)',
        // The darkened green the token layer already keeps for text. Exposed
        // here too because a ring or border is held to WCAG 1.4.11's 3:1 the
        // same way text is, and the fill green measures 2.18:1 on a light
        // surface. It flips to the bright value in dark mode on its own.
        'ds-green-text': 'var(--ds-green-text)',
        // Dark surfaces (hero sections — always dark in both modes)
        'ds-navy':       '#141414',
        'ds-navy2':      '#1C1C1C',
        'ds-navy3':      '#262626',
        // Text
        'ds-ink':        'var(--ds-ink)',
        'ds-ink2':       'var(--ds-ink2)',
        'ds-ink3':       'var(--ds-ink3)',
        // Semantic
        'ds-blue':       'var(--ds-blue)',
        'ds-amber':      'var(--ds-amber)',
        'ds-red':        'var(--ds-red)',
        'ds-purple':     'var(--ds-purple)',
        'ds-purple-lt':  'var(--ds-purple-lt)',
        'ds-whatsapp':   'var(--ds-whatsapp)',
        // Admin Portal 2.0 — ALTITUDE-derived accent layer, admin-only (light
        // theme only; see styles.css for the contrast notes on each pair).
        'ds-admin-forest':      'var(--ds-admin-forest)',
        'ds-admin-emerald':     'var(--ds-admin-emerald)',
        'ds-admin-dark-forest': 'var(--ds-admin-dark-forest)',
        'ds-admin-lime':        'var(--ds-admin-lime)',
        'ds-admin-lime-tint':   'var(--ds-admin-lime-tint)',
        'ds-admin-warm-white':  'var(--ds-admin-warm-white)',
        'ds-admin-on-lime':     'var(--ds-admin-on-lime)',
        // Semantic tints — mode-aware, so status chips stay legible in dark mode
        'ds-blue-lt':    'var(--ds-info-tint)',
        'ds-amber-lt':   'var(--ds-warning-tint)',
        'ds-red-lt':     'var(--ds-danger-tint)',
        // SurePath brand — always-on values (not mode-switched)
        'sp-green':      '#2B8040',
        'sp-emerald':    '#0F4724',
        'sp-graphite':   '#1C1C1C',
        // Dark mode explicit aliases (for opacity-modifier usage in header/nav)
        'ds-dk-bg':      '#0D0D0D',
        'ds-dk-s1':      '#161616',
        'ds-dk-s2':      '#1F1F1F',
        'ds-dk-bd':      '#2B2B2B',
      },
      animation: {
        'fade-up':       'fade-up 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'fade-in':       'fade-in 0.5s ease-out forwards',
        'mesh':          'mesh 20s ease infinite',
        'float':         'float 5s ease-in-out infinite',
        'pop-in':        'popIn 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'shimmer-fast':  'shimmer 1.5s infinite linear',
        'blob':          'blob 10s infinite alternate ease-in-out',
        'pulse-soft':    'pulseSoft 4s ease-in-out infinite',
        'flow':          'flow 30s linear infinite',
        'draw-check':    'drawCheck 0.6s cubic-bezier(0.65, 0, 0.45, 1) forwards',
        // Admin Portal 2.0 — DetailDrawer panel entrance.
        'slide-in-right': 'slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        // Admin Portal 2.0 — DetailDrawer panel exit (motion polish pass).
        'slide-out-right': 'slideOutRight 0.2s cubic-bezier(0.4, 0, 1, 1) forwards',
      },
      keyframes: {
        'fade-up': {
          '0%':   { opacity: '0', transform: 'translateY(20px)', filter: 'blur(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)',     filter: 'blur(0)' },
        },
        'fade-in': {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideInRight: {
          '0%':   { transform: 'translateX(24px)', opacity: '0' },
          '100%': { transform: 'translateX(0)',     opacity: '1' },
        },
        slideOutRight: {
          '0%':   { transform: 'translateX(0)',    opacity: '1' },
          '100%': { transform: 'translateX(24px)', opacity: '0' },
        },
        mesh: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%':      { backgroundPosition: '100% 50%' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%':      { transform: 'translateY(-15px)' },
        },
        popIn: {
          '0%':   { transform: 'scale(0.95)', opacity: '0' },
          '100%': { transform: 'scale(1)',    opacity: '1' },
        },
        shimmer: {
          '0%':   { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        blob: {
          '0%':   { transform: 'translate(0px, 0px) scale(1)' },
          '33%':  { transform: 'translate(30px, -50px) scale(1.1)' },
          '66%':  { transform: 'translate(-20px, 20px) scale(0.9)' },
          '100%': { transform: 'translate(0px, 0px) scale(1)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%':      { opacity: '0.8', transform: 'scale(1.05)' },
        },
        flow: {
          '0%':   { strokeDashoffset: '1000' },
          '100%': { strokeDashoffset: '0' },
        },
        drawCheck: {
          to: { strokeDashoffset: '0' },
        },
      },
      boxShadow: {
        // Skala bawaan Tailwind dilunakkan (dipakai ±600 kali di seluruh apps).
        sm: '0 1px 2px rgb(28 28 28 / 0.05)',
        DEFAULT: soft('0 1px 2px rgb(28 28 28 / 0.05)', '0 2px 8px -2px rgb(28 28 28 / 0.06)'),
        md: soft('0 1px 2px rgb(28 28 28 / 0.04)', '0 6px 16px -6px rgb(28 28 28 / 0.10)'),
        lg: soft('0 2px 4px rgb(28 28 28 / 0.04)', '0 12px 28px -10px rgb(28 28 28 / 0.12)'),
        xl: soft('0 2px 6px rgb(28 28 28 / 0.05)', '0 20px 40px -16px rgb(28 28 28 / 0.14)'),
        '2xl': soft('0 4px 10px rgb(28 28 28 / 0.05)', '0 32px 64px -24px rgb(28 28 28 / 0.18)'),
        'sp-card':   '0 1px 3px rgba(0,0,0,0.02), 0 1px 2px rgba(0,0,0,0.02)',
        'sp-hero':   '0 12px 32px -12px rgba(24,112,56,0.28)',
        'sp-modal':  '0 4px 12px rgb(28 28 28 / 0.06), 0 32px 64px -24px rgb(28 28 28 / 0.22)',
        // DS v2 shadows
        'ds-xs':     '0 1px 2px 0 rgb(0 0 0 / 0.02)',
        'ds-sm':     '0 1px 3px 0 rgb(0 0 0 / 0.04), 0 1px 2px -1px rgb(0 0 0 / 0.04)',
        'ds-md':     '0 4px 6px -1px rgb(0 0 0 / 0.05), 0 2px 4px -2px rgb(0 0 0 / 0.05)',
        'ds-lg':     '0 10px 15px -3px rgb(0 0 0 / 0.06), 0 4px 6px -4px rgb(0 0 0 / 0.06)',
        'ds-xl':     '0 20px 25px -5px rgb(0 0 0 / 0.07), 0 8px 10px -6px rgb(0 0 0 / 0.07)',
        'ds-card':   '0 1px 3px 0 rgb(0 0 0 / 0.02), 0 1px 2px 0 rgb(0 0 0 / 0.02)',
        'ds-card-hover': '0 4px 12px -2px rgb(0 0 0 / 0.06), 0 2px 4px -2px rgb(0 0 0 / 0.06)',
        'ds-green':  '0 10px 24px -10px rgba(24,112,56,0.35)',
        'ds-navy':   '0 12px 32px -12px rgb(28 28 28 / 0.30)',
      },
    },
  },
  plugins: [],
};
