// GlassSkeleton.tsx — skeleton kaca berbentuk konten (v2.57.0, §17).
//
// Bidang beku netral dengan kilau putih yang lewat (`.icy-skel`). Bentuknya
// meniru isi asli supaya tata letak tidak melompat saat data datang.
// Tiap preset adalah satu wilayah role="status" dengan teks "Memuat …" untuk
// pembaca layar; bentuk-bentuknya sendiri aria-hidden.
import React from 'react';

export const GlassSkel: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className = '', style }) => (
  <span aria-hidden className={`icy-skel block ${className}`} style={style} />
);

const Region: React.FC<{ label: string; className?: string; children: React.ReactNode }> = ({ label, className = '', children }) => (
  <div role="status" aria-live="polite" aria-busy="true" className={className}>
    <span className="sr-only">{label}</span>
    {children}
  </div>
);

const Card: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <div aria-hidden className={`icy-glass rounded-[20px] ${className}`}>{children}</div>
);

/** Kartu ringkas: ikon, dua baris teks, dan dua angka. */
export const GlassSkeletonCard: React.FC<{ className?: string }> = ({ className = '' }) => (
  <Card className={`p-4 space-y-3 ${className}`}>
    <div className="flex items-center gap-3">
      <GlassSkel className="w-10 h-10 rounded-xl" />
      <div className="flex-1 space-y-2">
        <GlassSkel className="h-3.5 w-1/2" />
        <GlassSkel className="h-3 w-3/4" />
      </div>
      <GlassSkel className="h-6 w-16 rounded-full" />
    </div>
    <div className="grid grid-cols-2 gap-2">
      <GlassSkel className="h-9 rounded-xl" />
      <GlassSkel className="h-9 rounded-xl" />
    </div>
  </Card>
);

/** Beranda: kartu hero, empat ubin angka, lalu dua antrean. */
export const GlassSkeletonDashboard: React.FC<{ label?: string; className?: string }> = ({ label = 'Memuat beranda…', className = '' }) => (
  <Region label={label} className={`space-y-4 ${className}`}>
    <Card className="p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-3">
        <GlassSkel className="w-12 h-12 rounded-2xl" />
        <div className="flex-1 space-y-2">
          <GlassSkel className="h-3 w-24" />
          <GlassSkel className="h-5 w-48 max-w-full" />
        </div>
      </div>
      <GlassSkel className="h-9 w-40" />
      <div className="flex gap-2">
        <GlassSkel className="h-10 w-32 rounded-xl" />
        <GlassSkel className="h-10 w-28 rounded-xl" />
      </div>
    </Card>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[0, 1, 2, 3].map((i) => (
        <Card key={i} className="p-4 space-y-3">
          <GlassSkel className="w-8 h-8 rounded-lg" />
          <GlassSkel className="h-6 w-16" />
          <GlassSkel className="h-3 w-24" />
        </Card>
      ))}
    </div>
    <div className="grid gap-3 lg:grid-cols-2">
      {[0, 1].map((i) => (
        <Card key={i} className="p-4 space-y-3">
          <GlassSkel className="h-3 w-32" />
          {[0, 1, 2].map((r) => (
            <div key={r} className="flex items-center gap-3">
              <GlassSkel className="w-9 h-9 rounded-xl" />
              <div className="flex-1 space-y-1.5">
                <GlassSkel className="h-3 w-2/3" />
                <GlassSkel className="h-2.5 w-1/3" />
              </div>
              <GlassSkel className="h-5 w-14 rounded-full" />
            </div>
          ))}
        </Card>
      ))}
    </div>
  </Region>
);

/** Daftar: bar filter lalu baris-baris kartu. */
export const GlassSkeletonList: React.FC<{ rows?: number; label?: string; className?: string; filters?: boolean }> = ({
  rows = 5,
  label = 'Memuat daftar…',
  className = '',
  filters = true,
}) => (
  <Region label={label} className={`space-y-3 ${className}`}>
    {filters && (
      <div className="flex gap-2 overflow-hidden" aria-hidden>
        {[64, 88, 72, 96].map((w, i) => <GlassSkel key={i} className="h-9 rounded-full shrink-0" style={{ width: w }} />)}
      </div>
    )}
    {Array.from({ length: rows }).map((_, i) => (
      <Card key={i} className="p-4 flex items-center gap-3">
        <GlassSkel className="w-10 h-10 rounded-xl shrink-0" />
        <div className="flex-1 min-w-0 space-y-2">
          <GlassSkel className="h-3.5" style={{ width: `${62 - (i % 3) * 10}%` }} />
          <GlassSkel className="h-3 w-1/3" />
        </div>
        <div className="hidden sm:block space-y-2 text-right">
          <GlassSkel className="h-3.5 w-24 ml-auto" />
          <GlassSkel className="h-5 w-16 rounded-full ml-auto" />
        </div>
      </Card>
    ))}
  </Region>
);

/** Formulir: stepper, judul, dan isian. */
export const GlassSkeletonForm: React.FC<{ label?: string; className?: string; fields?: number }> = ({
  label = 'Memuat formulir…',
  className = '',
  fields = 4,
}) => (
  <Region label={label} className={`space-y-4 ${className}`}>
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <React.Fragment key={i}>
            <GlassSkel className="w-8 h-8 rounded-full shrink-0" />
            {i < 4 && <GlassSkel className="h-[3px] flex-1 rounded-full" />}
          </React.Fragment>
        ))}
      </div>
    </Card>
    <Card className="p-5 space-y-4">
      <GlassSkel className="h-5 w-48 max-w-full" />
      <GlassSkel className="h-3 w-72 max-w-full" />
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <GlassSkel className="h-3 w-24" />
            <GlassSkel className="h-12 rounded-xl" />
          </div>
        ))}
      </div>
    </Card>
  </Region>
);

export default GlassSkel;
