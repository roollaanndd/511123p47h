import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Sparkles, Upload, XCircle } from 'lucide-react';
import { Button, useHaptic } from '../../ui';
import {
  buildMessySampleWorkbook, buildTemplateWorkbook, COLLECTION_FIELDS, columnShapes, guessColumnMapping,
  MAX_IMPORT_BYTES, readWorkbook, unmappedRequired, validateRows,
  type CollectionField, type ColumnMapping, type MappingSource, type ParsedSheet,
} from '../../../services/wacrmCollectionImport';
import { suggestMappingWithAi } from '../../../services/wacrmAiMapper';
import { useWacrmDemo } from '../WacrmDemoStore';
import { SectionTitle } from '../shared';

const SOURCE_LABEL: Record<MappingSource, string> = { rule: 'Otomatis', ai: 'Saran AI', manual: 'Manual' };
const SOURCE_TONE: Record<MappingSource, string> = {
  rule: 'bg-ds-card2 text-ds-ink2',
  ai: 'bg-ds-green-tint text-ds-green',
  manual: 'bg-ds-blue-lt text-jade-700',
};

function downloadBuffer(buf: ArrayBuffer, name: string) {
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ImportView: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { addImported, today } = useWacrmDemo();
  const haptic = useHaptic();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState<ParsedSheet[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [error, setError] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState('');
  const [result, setResult] = useState<{ added: number; updated: number } | null>(null);

  const sheet = sheets[sheetIdx];

  const loadBuffer = (buf: ArrayBuffer, name: string) => {
    try {
      const parsed = readWorkbook(buf).filter((s) => s.headers.length > 0 && s.rows.length > 0);
      if (parsed.length === 0) { setError('File tidak berisi tabel yang bisa dibaca.'); return; }
      setSheets(parsed);
      setSheetIdx(0);
      setMapping(guessColumnMapping(parsed[0].headers));
      setFileName(name);
      setResult(null);
      setAiNote('');
      setError('');
      haptic.success();
    } catch {
      setError('File tidak bisa dibuka. Pastikan formatnya .xlsx, .xls, atau .csv.');
      haptic.error();
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) { setError('Ukuran file lebih dari 10 MB. Pecah menjadi beberapa file.'); haptic.error(); return; }
    loadBuffer(await file.arrayBuffer(), file.name);
  };

  const pickSheet = (i: number) => {
    setSheetIdx(i);
    setMapping(guessColumnMapping(sheets[i].headers));
    setAiNote('');
  };

  const setField = (field: CollectionField, header: string) => {
    haptic.selection();
    setMapping((prev) => {
      const next = { ...prev };
      if (!header) delete next[field];
      else next[field] = { header, confidence: 1, source: 'manual' };
      return next;
    });
  };

  const askAi = async () => {
    if (!sheet) return;
    setAiBusy(true); setAiNote(''); setError('');
    try {
      // Hanya judul kolom dan bentuk nilai (mis. "angka 7 digit") yang dikirim; isi data debitur tidak.
      const next = await suggestMappingWithAi(sheet.headers, columnShapes(sheet.headers, sheet.rows), mapping);
      const added = COLLECTION_FIELDS.filter((f) => !mapping[f.field] && next[f.field]).length;
      setMapping(next);
      setAiNote(added > 0 ? `AI menyarankan ${added} kolom tambahan. Periksa sebelum lanjut.` : 'AI tidak menemukan kolom tambahan.');
      haptic.success();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'AI belum bisa membantu sekarang. Petakan kolom secara manual.');
      haptic.error();
    } finally {
      setAiBusy(false);
    }
  };

  const validation = useMemo(
    () => (sheet ? validateRows(sheet.rows, mapping, today, sheet.headerRow + 1) : null),
    [sheet, mapping, today],
  );
  const missing = unmappedRequired(mapping);
  const usedHeaders = new Set(Object.values(mapping).map((m) => m?.header));
  const unusedHeaders = sheet ? sheet.headers.filter((h) => !usedHeaders.has(h)) : [];

  const commit = () => {
    if (!validation) return;
    setResult(addImported(validation.records));
    haptic.success();
  };

  if (result) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-ds-border bg-ds-card p-6 text-center shadow-ds-card">
        <CheckCircle2 size={40} className="mx-auto text-ds-green" />
        <h2 className="text-lg font-extrabold">Data masuk ke daftar debitur</h2>
        <p className="text-sm text-ds-ink3">{result.added} debitur baru, {result.updated} diperbarui dari {fileName}.</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button onClick={onDone}>Lihat daftar debitur</Button>
          <Button variant="secondary" onClick={() => { setResult(null); setSheets([]); setFileName(''); }}>Impor file lain</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Impor data debitur dari Excel"
        description="Unggah file apa adanya. Sistem mengenali kolom, AI membantu kolom yang namanya tidak baku, lalu setiap baris diperiksa sebelum masuk."
        action={<Button size="sm" variant="secondary" leftIcon={<Download size={14} />} onClick={() => downloadBuffer(buildTemplateWorkbook(), 'template-pathy-coll.xlsx')}>Unduh template</Button>}
      />

      {!sheet && (
        <div className="grid gap-3 md:grid-cols-2">
          <button
            type="button" onClick={() => fileRef.current?.click()}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ds-border bg-ds-card p-8 text-center transition-colors hover:border-brand-700/50"
          >
            <Upload size={28} className="text-ds-green" />
            <span className="text-sm font-bold text-ds-ink">Pilih file Excel</span>
            <span className="text-2xs text-ds-ink3">.xlsx, .xls, atau .csv, maksimal 10 MB dan 5.000 baris</span>
          </button>
          <button
            type="button" onClick={() => loadBuffer(buildMessySampleWorkbook(today), 'contoh-tagihan-berantakan.xlsx')}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-ds-border bg-ds-card p-8 text-center shadow-ds-card transition-colors hover:border-brand-700/50"
          >
            <FileSpreadsheet size={28} className="text-ds-amber" />
            <span className="text-sm font-bold text-ds-ink">Coba dengan file contoh</span>
            <span className="text-2xs text-ds-ink3">Kolom tidak baku dan beberapa baris salah, untuk melihat cara sistem memeriksanya</span>
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-ds-red-lt px-3 py-2 text-sm text-ds-red">
          <XCircle size={16} className="mt-0.5 flex-shrink-0" /> {error}
        </p>
      )}

      {sheet && validation && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <FileSpreadsheet size={16} className="text-ds-green" />
            <span className="font-semibold text-ds-ink">{fileName}</span>
            {sheets.length > 1 && (
              <select aria-label="Pilih sheet" value={sheetIdx} onChange={(e) => pickSheet(Number(e.target.value))} className="h-9 rounded-lg border border-ds-border bg-ds-card px-2 text-sm">
                {sheets.map((s, i) => <option key={s.sheetName} value={i}>{s.sheetName}</option>)}
              </select>
            )}
            <span className="text-ds-ink3">{sheet.rows.length} baris, judul kolom di baris {sheet.headerRow}</span>
            <button type="button" className="ml-auto text-xs font-semibold text-ds-green underline" onClick={() => { setSheets([]); setFileName(''); }}>Ganti file</button>
          </div>

          <section className="rounded-2xl border border-ds-border bg-ds-card shadow-ds-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ds-border p-4">
              <div>
                <h3 className="text-sm font-extrabold">1. Cocokkan kolom</h3>
                <p className="text-2xs text-ds-ink3">Kolom bertanda * wajib ada. {unusedHeaders.length > 0 && `Kolom file yang belum dipakai: ${unusedHeaders.join(', ')}.`}</p>
              </div>
              <Button size="sm" variant="outline" loading={aiBusy} leftIcon={<Sparkles size={14} />} onClick={askAi}>Bantu petakan dengan AI</Button>
            </div>
            {aiNote && <p className="border-b border-ds-border bg-ds-green-tint px-4 py-2 text-xs text-ds-green">{aiNote}</p>}
            <ul className="divide-y divide-ds-border">
              {COLLECTION_FIELDS.map((f) => {
                const m = mapping[f.field];
                return (
                  <li key={f.field} className="grid grid-cols-1 items-center gap-2 px-4 py-2.5 sm:grid-cols-[200px_1fr_110px]">
                    <span className="text-sm font-semibold text-ds-ink">{f.label}{f.required && <span className="text-ds-red"> *</span>}</span>
                    <select
                      aria-label={`Kolom file untuk ${f.label}`}
                      value={m?.header ?? ''} onChange={(e) => setField(f.field, e.target.value)}
                      className={`h-9 rounded-lg border bg-ds-card px-2 text-sm ${!m && f.required ? 'border-ds-red' : 'border-ds-border'}`}
                    >
                      <option value="">Tidak ada di file</option>
                      {sheet.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                    <span>
                      {m && (
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-2xs font-bold ${SOURCE_TONE[m.source]}`}>
                          {SOURCE_LABEL[m.source]}{m.source !== 'manual' && ` ${Math.round(m.confidence * 100)}%`}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-2xl border border-ds-border bg-ds-card p-4 shadow-ds-card">
            <h3 className="text-sm font-extrabold">2. Hasil pemeriksaan</h3>
            {missing.length > 0 ? (
              <p className="mt-2 text-sm text-ds-red">Cocokkan dulu kolom wajib: {missing.map((k) => COLLECTION_FIELDS.find((f) => f.field === k)?.label).join(', ')}.</p>
            ) : (
              <>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-ds-green-tint p-3"><p className="text-xl font-extrabold text-ds-green">{validation.validRows - validation.warningRows}</p><p className="text-2xs text-ds-ink3">Siap masuk</p></div>
                  <div className="rounded-xl bg-ds-amber-lt p-3"><p className="text-xl font-extrabold text-ds-amber">{validation.warningRows}</p><p className="text-2xs text-ds-ink3">Masuk, ada catatan</p></div>
                  <div className="rounded-xl bg-ds-red-lt p-3"><p className="text-xl font-extrabold text-ds-red">{validation.errorRows}</p><p className="text-2xs text-ds-ink3">Ditolak</p></div>
                </div>
                {validation.issues.length > 0 && (
                  <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto">
                    {validation.issues.slice(0, 60).map((iss, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs">
                        {iss.level === 'error'
                          ? <XCircle size={14} className="mt-0.5 flex-shrink-0 text-ds-red" />
                          : <AlertTriangle size={14} className="mt-0.5 flex-shrink-0 text-ds-amber" />}
                        <span className="text-ds-ink2"><strong>Baris {iss.row}</strong>: {iss.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-2xs text-ds-ink3">Baris yang ditolak tidak ikut masuk. Perbaiki di Excel lalu impor ulang; kontrak yang sama akan diperbarui, bukan digandakan.</p>
                  <Button disabled={validation.validRows === 0} onClick={commit}>Tambahkan {validation.validRows} debitur</Button>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default ImportView;
