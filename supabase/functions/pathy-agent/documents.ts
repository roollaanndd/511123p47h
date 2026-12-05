// pathy-agent/documents.ts — arsip dokumen lampiran ke sp_user_documents.
//
// Dipanggil sebelum model berjalan: apa yang difoto pengguna tetap tersimpan
// untuk sesi depan. Tidak pernah memblokir atau gagalkan giliran.

export async function archiveDocuments(ctx: {
  db: any;
  caller: { ownerId: string; ownerIds: string[] };
  documents: { type: string; label?: string | null; fields: Record<string, unknown>; confidence?: number | null }[];
}): Promise<void> {
  if (!ctx.documents || ctx.documents.length === 0) return;

  const rows = ctx.documents.map((d) => ({
    user_id: ctx.caller.ownerId,
    owner_ids: ctx.caller.ownerIds,
    doc_type: d.type,
    label: d.label ?? null,
    fields: d.fields ?? {},
    confidence: d.confidence ?? null,
    source: 'CLIENT',
    created_at: new Date().toISOString(),
  }));

  try {
    const { error } = await ctx.db.from('sp_user_documents').insert(rows);
    if (error) {
      // Tabel belum ada? Gagal diam-diam — giliran tetap jalan.
      console.warn('archiveDocuments:', error.message);
    }
  } catch (e) {
    console.warn('archiveDocuments threw:', e);
  }
}
