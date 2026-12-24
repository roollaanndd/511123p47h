// Pertumbuhan bulan berjalan yang adil: tanggal 1 sampai hari ini dibandingkan
// dengan tanggal 1 sampai tanggal yang sama bulan lalu. Dulu bulan berjalan
// dibandingkan dengan satu bulan penuh, jadi setiap tanggal 1 tampil -100%.

export interface MonthToDateGrowth {
  current: number;
  previous: number;
  /** null = belum ada pembanding (bulan lalu 0 pada periode yang sama). */
  pct: number | null;
  /** Tanggal terakhir yang ikut dihitung di bulan lalu. */
  previousUntil: Date;
}

export function monthToDateGrowth(
  rows: ReadonlyArray<{ date: string | null | undefined; amount: number | null | undefined }>,
  now: Date = new Date(),
): MonthToDateGrowth {
  const y = now.getFullYear();
  const m = now.getMonth();
  const daysInPrevious = new Date(y, m, 0).getDate();
  const day = Math.min(now.getDate(), daysInPrevious);
  const previousUntil = new Date(y, m - 1, day);
  let current = 0;
  let previous = 0;
  for (const row of rows) {
    if (!row.date) continue;
    const d = new Date(row.date);
    if (Number.isNaN(d.getTime()) || d > now) continue;
    const amount = Number(row.amount) || 0;
    if (d.getFullYear() === y && d.getMonth() === m) current += amount;
    else if (d.getFullYear() === previousUntil.getFullYear() && d.getMonth() === previousUntil.getMonth() && d.getDate() <= day) previous += amount;
  }
  return { current, previous, pct: previous > 0 ? ((current - previous) / previous) * 100 : null, previousUntil };
}
