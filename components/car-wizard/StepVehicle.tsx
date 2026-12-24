import React, { useMemo, useState } from 'react';
import { VEHICLE_BRANDS, getModelsForBrand, getMarketValueForYear } from '../../services/vehicleDatabase';
import { extractStnkOcr, type StnkOcrResult } from '../../services/stnkOcr';
import { compressImageBase64 } from '../../services/geminiService';
import { formatIDR } from './WizardUI';
import { REGEX } from '../../services/authService';
import { DocumentPhoto, Field, inputCls, Notice, Section, Select } from './parts';

interface StepVehicleProps {
  vehicle: any;
  setVehicle: (v: any) => void;
  entryMode: 'DATABASE' | 'MANUAL';
  setEntryMode: (m: 'DATABASE' | 'MANUAL') => void;
  handlePlateChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  formatInputCurrency: (val: string) => string;
  loading: boolean;
  setLoading: (l: boolean) => void;
  loadingType: 'KTP' | 'STNK' | 'SURVEY' | null;
  setLoadingType: (t: 'KTP' | 'STNK' | 'SURVEY' | null) => void;
  setStnkResult?: (res: any) => void;
  /** Foto STNK yang sudah terbaca. Dipakai lagi di langkah foto, jadi tidak diminta dua kali. */
  stnkPhoto?: string | null;
  onStnkPhoto?: (dataUrl: string) => void;
}

const FIELD_NAMES = {
  plate: 'plat nomor', vin: 'nomor rangka', year: 'tahun', brand: 'merek', model: 'tipe',
} as const;

const OcrNotice: React.FC<{ result: StnkOcrResult }> = ({ result }) => {
  if (result.status === 'UNCLEAR' || result.status === 'ERROR') {
    return (
      <Notice tone="warn" title="STNK tidak terbaca">
        Fotonya mungkin buram atau terpotong. Foto ulang, atau isi datanya di bawah.
      </Notice>
    );
  }
  if (result.ok) return <Notice tone="ok" title="STNK terbaca">Data di bawah sudah terisi. Periksa lagi sebelum lanjut.</Notice>;
  const missing = (Object.keys(FIELD_NAMES) as (keyof typeof FIELD_NAMES)[])
    .filter((k) => !result.validation[k]).map((k) => FIELD_NAMES[k]);
  return (
    <Notice tone="warn" title="STNK terbaca sebagian">
      Isi atau periksa sendiri: {missing.join(', ') || 'semua data di bawah'}.
    </Notice>
  );
};

const StepVehicle: React.FC<StepVehicleProps> = ({
  vehicle, setVehicle, entryMode, setEntryMode, handlePlateChange, formatInputCurrency,
  loading, setLoading, loadingType, setLoadingType, setStnkResult, stnkPhoto = null, onStnkPhoto,
}) => {
  const [ocrResult, setOcrResult] = useState<StnkOcrResult | null>(null);
  // Pesan salah baru tampil setelah kolom ditinggalkan.
  const [left, setLeft] = useState<Record<string, boolean>>({});
  const scanning = loading && loadingType === 'STNK';
  const fromList = entryMode === 'DATABASE';

  const availableModels = useMemo(() => getModelsForBrand(vehicle.brand), [vehicle.brand]);
  const marketValue = useMemo(
    () => (fromList && vehicle.brand && vehicle.model ? getMarketValueForYear(vehicle.brand, vehicle.model, vehicle.year) : null),
    [fromList, vehicle.brand, vehicle.model, vehicle.year],
  );

  const handleStnkAutofill = (file: File) => {
    setLoading(true);
    setLoadingType('STNK');
    setOcrResult(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      const result = await extractStnkOcr(base64, file.type);
      setLoading(false);
      setLoadingType(null);
      setOcrResult(result);

      if (!result.ok && result.status !== 'PARTIAL') {
        setEntryMode('MANUAL');
        if (result.notes) console.warn('STNK OCR failed:', result.notes);
        return;
      }

      // Simpan salinan kecil: foto kamera asli berukuran beberapa megabita
      // terlalu besar untuk ditahan WebView Android sepanjang pembelian.
      if (onStnkPhoto) void compressImageBase64(base64, 1600).then(onStnkPhoto, () => onStnkPhoto(base64));
      setStnkResult?.({
        ownerName: result.ownerName ?? '',
        plate: result.plate ?? '',
        brand: result.brand ?? '',
        model: result.model ?? '',
        color: result.color ?? '',
        year: result.year ? String(result.year) : '',
        vin: result.vin ?? '',
        engine: result.engineNo ?? '',
        status: result.status === 'OK' || result.status === 'PARTIAL' ? 'OK' : 'UNCLEAR',
      });

      const matchedBrand = result.brand && VEHICLE_BRANDS.includes(result.brand) ? result.brand : '';
      const matchedModel = matchedBrand
        ? (getModelsForBrand(matchedBrand).find(m => result.model && m.toUpperCase() === result.model.toUpperCase()) ?? result.model)
        : result.model;
      const yearInt = result.year ?? new Date().getFullYear();
      const price = matchedBrand && matchedModel ? (getMarketValueForYear(matchedBrand, matchedModel, yearInt) ?? 0) : 0;

      setVehicle((prev: any) => ({
        ...prev,
        brand: matchedBrand || result.brand || prev.brand,
        model: matchedModel || result.model || prev.model,
        year: yearInt || prev.year,
        plate: result.plate || prev.plate,
        vin: result.vin || prev.vin,
        engine: result.engineNo || prev.engine,
        color: result.color || prev.color,
        price: price || prev.price,
        manualPrice: !price,
        condition: yearInt < new Date().getFullYear() ? 'USED' : 'NEW',
      }));
      setEntryMode(matchedBrand ? 'DATABASE' : 'MANUAL');
    };
    reader.readAsDataURL(file);
  };

  const plateError = left.plate && vehicle.plate && !REGEX.PLATE.test(vehicle.plate) ? 'Tulis seperti di STNK, contoh B 1234 XYZ.' : null;
  const vinError = left.vin && vehicle.vin && !REGEX.VIN.test(vehicle.vin) ? 'Nomor rangka biasanya 17 huruf dan angka. Periksa lagi di STNK.' : null;

  return (
    <>
      <Section title="Isi otomatis dari STNK">
        <DocumentPhoto
          name="STNK"
          hint="Merek, tipe, tahun, plat, dan nomor rangka terisi sendiri dari foto."
          preview={stnkPhoto}
          busy={scanning}
          onPick={handleStnkAutofill}
        />
      </Section>

      {ocrResult && <OcrNotice result={ocrResult} />}

      <Section title="Data mobil">
        <div role="group" aria-label="Cara mengisi merek dan tipe" className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-ds-card2 p-1">
          {([['DATABASE', 'Pilih dari daftar'], ['MANUAL', 'Ketik manual']] as const).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={entryMode === mode}
              onClick={() => setEntryMode(mode)}
              className={`min-h-[44px] rounded-lg px-2 text-sm font-medium transition-colors ${
                entryMode === mode ? 'bg-white text-ds-green shadow-sm dark:bg-white/15' : 'text-ds-ink2 hover:text-ds-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="car-brand" label="Merek">
            {fromList ? (
              <Select value={vehicle.brand} onChange={(e) => setVehicle({ ...vehicle, brand: e.target.value, model: '' })}>
                <option value="">Pilih merek</option>
                {VEHICLE_BRANDS.map(b => <option key={b} value={b}>{b}</option>)}
              </Select>
            ) : (
              <input className={inputCls} value={vehicle.brand} onChange={e => setVehicle({ ...vehicle, brand: e.target.value.toUpperCase() })} />
            )}
          </Field>
          <Field id="car-model" label="Tipe" hint={fromList && !vehicle.brand ? 'Pilih merek dulu.' : undefined}>
            {fromList ? (
              <Select
                value={vehicle.model}
                disabled={!vehicle.brand}
                onChange={(e) => {
                  const model = e.target.value;
                  const yearPrice = getMarketValueForYear(vehicle.brand, model, vehicle.year);
                  setVehicle({ ...vehicle, model, ...(yearPrice ? { price: yearPrice, manualPrice: false } : {}) });
                }}
              >
                <option value="">Pilih tipe</option>
                {availableModels.map(m => <option key={m} value={m}>{m}</option>)}
              </Select>
            ) : (
              <input className={inputCls} value={vehicle.model} onChange={e => setVehicle({ ...vehicle, model: e.target.value.toUpperCase() })} />
            )}
          </Field>
          <Field id="car-year" label="Tahun pembuatan">
            <Select value={vehicle.year} onChange={e => setVehicle({ ...vehicle, year: parseInt(e.target.value) })}>
              {Array.from({ length: new Date().getFullYear() - 2000 + 1 }, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}
            </Select>
          </Field>
          <Field id="car-plate" label="Plat nomor" error={plateError}>
            <input placeholder="B 1234 XYZ" autoCapitalize="characters" autoComplete="off" className={`${inputCls} font-mono`} value={vehicle.plate} onChange={handlePlateChange} onBlur={() => setLeft(l => ({ ...l, plate: true }))} />
          </Field>
          <div className="sm:col-span-2">
            <Field
              id="car-price"
              label="Harga mobil saat ini (Rp)"
              hint={marketValue
                ? `Premi dihitung dari harga ini. Harga pasar ${vehicle.year} sekitar ${formatIDR(Math.round(marketValue * 0.95))} sampai ${formatIDR(Math.round(marketValue * 1.05))}.`
                : 'Premi dihitung dari harga ini. Pakai perkiraan harga jual mobil Anda sekarang.'}
            >
              <input
                inputMode="numeric"
                autoComplete="off"
                placeholder="Contoh: 250.000.000"
                className={`${inputCls} tabular-nums`}
                value={vehicle.price ? formatInputCurrency(vehicle.price.toString()) : ''}
                onChange={e => setVehicle({ ...vehicle, price: parseInt(e.target.value.replace(/\D/g, '') || '0'), manualPrice: true })}
              />
            </Field>
          </div>
          <Field id="car-vin" label="Nomor rangka" error={vinError} hint="Ada di STNK, 17 huruf dan angka.">
            <input maxLength={17} autoCapitalize="characters" autoComplete="off" className={`${inputCls} font-mono uppercase`} value={vehicle.vin} onChange={e => setVehicle({ ...vehicle, vin: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} onBlur={() => setLeft(l => ({ ...l, vin: true }))} />
          </Field>
          <Field id="car-engine" label="Nomor mesin" hint="Ada di STNK, di bawah nomor rangka.">
            <input autoCapitalize="characters" autoComplete="off" className={`${inputCls} font-mono uppercase`} value={vehicle.engine} onChange={e => setVehicle({ ...vehicle, engine: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} />
          </Field>
        </div>
      </Section>
    </>
  );
};

export default StepVehicle;
