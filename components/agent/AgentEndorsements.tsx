import React, { useState, useEffect, useCallback } from 'react';
import { Language } from '../../types';
import {
  createEndorsement,
  getAgentEndorsements,
  getAgentOrders,
  type SpEndorsement,
  type SpPolicyOrder,
} from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import { AgentArtKeyframes, AgentHero } from './AgentArt';
import { AgArt } from './ui/art';
import { AgBottomSheet, AgButton, AgEmpty, AgLoadError, AgScreenSkeleton } from './ui/kit';

interface Props {
  agentId: string;
  lang: Language;
}

const ENDORSEMENT_TYPES: SpEndorsement['type'][] = [
  'ADDRESS', 'PLATE', 'SUM_INSURED', 'ADDON', 'DRIVER', 'OTHER',
];

const TYPE_LABELS: Record<SpEndorsement['type'], string> = {
  ADDRESS:     'Perubahan Alamat',
  PLATE:       'Perubahan Plat Nomor',
  SUM_INSURED: 'Perubahan Harga Pertanggungan',
  ADDON:       'Tambah / Hapus Perluasan',
  DRIVER:      'Perubahan Pengemudi',
  OTHER:       'Lainnya',
};

const STATUS_STYLE: Record<SpEndorsement['status'], string> = {
  PENDING:  'bg-amber-500/10 text-ds-amber border-amber-500/30',
  APPROVED: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 border-brand-500/30',
  REJECTED: 'bg-rose-500/10 text-rose-600 border-rose-500/30',
};

const ENDORSEMENT_FEE = 50_000;

function fmtDate(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

const AgentEndorsements: React.FC<Props> = ({ agentId, lang }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);

  const [endorsements, setEndorsements] = useState<SpEndorsement[]>([]);
  const [issuedOrders, setIssuedOrders] = useState<SpPolicyOrder[]>([]);
  const [loading, setLoading] = useState(true);
  // Gagal muat tidak boleh tampil sebagai "belum ada".
  const [loadError, setLoadError] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  // Form state
  const [formOrderId, setFormOrderId] = useState('');
  const [formType, setFormType] = useState<SpEndorsement['type']>('ADDRESS');
  const [formOldValue, setFormOldValue] = useState('');
  const [formNewValue, setFormNewValue] = useState('');
  const [formDescription, setFormDescription] = useState('');

  const loadData = useCallback(async () => {
    if (!agentId) return;
    setLoading(true);
    try {
      const [endsm, orders] = await Promise.all([
        getAgentEndorsements(agentId, true),
        getAgentOrders(agentId, true),
      ]);
      setEndorsements(endsm);
      setIssuedOrders(orders.filter((o) => o.status === 'ISSUED'));
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => { void loadData(); }, [loadData]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!formOrderId || !formDescription.trim()) return;
    setSubmitting(true);
    const result = await createEndorsement({
      order_id:    formOrderId,
      agent_id:    agentId,
      type:        formType,
      description: formDescription.trim(),
      old_value:   formOldValue.trim() || undefined,
      new_value:   formNewValue.trim() || undefined,
      fee:         ENDORSEMENT_FEE,
    });
    setSubmitting(false);
    if (result) {
      setEndorsements((prev) => [result, ...prev]);
      setShowModal(false);
      resetForm();
      setSuccessMsg(t('Endorsement request submitted!', 'Permintaan endors berhasil dikirim!'));
      setTimeout(() => setSuccessMsg(''), 3000);
    }
  }

  function resetForm() {
    setFormOrderId('');
    setFormType('ADDRESS');
    setFormOldValue('');
    setFormNewValue('');
    setFormDescription('');
  }

  function openModal() {
    resetForm();
    setShowModal(true);
  }

  if (loading) {
    return (
      <AgScreenSkeleton label={t('Loading endorsements…', 'Memuat endorsemen…')} />
    );
  }

  return (
    <div className="px-4 pt-4 pb-6 space-y-5 max-w-lg mx-auto font-sora">

      {/* Header + CTA — hero banner */}
      <AgentArtKeyframes />
      {endorsements.length > 0 && <AgentHero
        title={t('Endorsements', 'Endorsemen')}
        subtitle={t('Policy amendment requests', 'Permintaan perubahan polis')}
        art={<AgArt name="hero-endorse" width={148} className="ag-herocard__art" />}
        tone="plum"
      >
        <AgButton variant="primary" size="sm" icon="plus" className="mt-3" onClick={openModal}>
          {t('Request', 'Ajukan')}
        </AgButton>
      </AgentHero>}

      {successMsg && (
        <div className="bg-white dark:bg-slate-900 border border-brand-200 dark:border-brand-500/30 rounded-2xl px-4 py-3 text-xs font-bold text-brand-700 dark:text-brand-300">
          {successMsg}
        </div>
      )}

      {/* List */}
      {loadError ? (
        <AgLoadError
          title={t('Requests could not be loaded', 'Daftar permintaan belum bisa dimuat')}
          body={t('Check your connection, then try again.', 'Periksa koneksi internet, lalu coba lagi.')}
          retryLabel={t('Try again', 'Coba lagi')}
          onRetry={() => void loadData()}
        />
      ) : endorsements.length === 0 ? (
        <div className="ag-glass overflow-hidden">
          <AgEmpty
            scene="verifikasi"
            title={t('No endorsement requests yet', 'Belum ada permintaan endorsemen')}
            body={t('Ask here when an issued policy needs a new address, plate, or cover.', 'Ajukan di sini saat alamat, pelat, atau jaminan pada polis yang sudah terbit perlu diubah.')}
            action={{ label: t('Request a change', 'Ajukan perubahan'), icon: 'plus', onClick: openModal }}
          />
        </div>
      ) : (
        <div className="ag-stagger space-y-3">
          {endorsements.map((e) => (
            <div
              key={e.id}
              className="bg-white dark:bg-white/5 border border-slate-100 dark:border-white/10 rounded-[20px] p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <span className={`inline-block px-2 py-0.5 rounded-full text-2xs font-bold border mr-2 ${STATUS_STYLE[e.status]}`}>
                    {e.status}
                  </span>
                  <span className="text-2xs font-black text-brand-700 dark:text-brand-300">
                    {TYPE_LABELS[e.type]}
                  </span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 flex-shrink-0">{fmtDate(e.created_at)}</span>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-200">{e.description}</p>

              {(e.old_value || e.new_value) && (
                <div className="flex gap-2 text-2xs">
                  {e.old_value && (
                    <span className="px-2 py-1 bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-full">
                      {t('Old:', 'Lama:')} {e.old_value}
                    </span>
                  )}
                  {e.new_value && (
                    <span className="px-2 py-1 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 rounded-full">
                      {t('New:', 'Baru:')} {e.new_value}
                    </span>
                  )}
                </div>
              )}

              {e.reviewer_notes && (
                <div className={`text-xs px-3 py-2 rounded-xl ${e.status === 'REJECTED' ? 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400' : 'bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400'}`}>
                  <span className="font-black">{t('Notes: ', 'Catatan: ')}</span>{e.reviewer_notes}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Modal ───────────────────────────────────────────────────────── */}
      <AgBottomSheet
        open={showModal}
        onClose={() => setShowModal(false)}
        title={t('Request Endorsement', 'Ajukan Endorsemen')}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Order select */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              {t('Select Policy', 'Pilih Polis')}
            </label>
            {issuedOrders.length === 0 ? (
              <p className="text-xs text-rose-500">{t('No issued policies found.', 'Tidak ada polis yang diterbitkan.')}</p>
            ) : (
              <select
                required
                value={formOrderId}
                onChange={(e) => setFormOrderId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-3 text-base text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
              >
                <option value="">{t('— Select —', '— Pilih —')}</option>
                {issuedOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_number ?? o.id.slice(0, 8)} — {o.client_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              {t('Type of Change', 'Jenis Perubahan')}
            </label>
            <select
              value={formType}
              onChange={(e) => setFormType(e.target.value as SpEndorsement['type'])}
              className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-3 text-base text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
            >
              {ENDORSEMENT_TYPES.map((type) => (
                <option key={type} value={type}>{TYPE_LABELS[type]}</option>
              ))}
            </select>
          </div>

          {/* Old / New value */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {t('Current Value', 'Nilai Sekarang')}
              </label>
              <input
                type="text"
                value={formOldValue}
                onChange={(e) => setFormOldValue(e.target.value)}
                placeholder={t('e.g. B 1234 ABC', 'mis. B 1234 ABC')}
                className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-3 text-base text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {t('New Value', 'Nilai Baru')}
              </label>
              <input
                type="text"
                value={formNewValue}
                onChange={(e) => setFormNewValue(e.target.value)}
                placeholder={t('e.g. B 5678 XYZ', 'mis. B 5678 XYZ')}
                className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-3 text-base text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              {t('Description', 'Keterangan')} *
            </label>
            <textarea
              required
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              rows={3}
              placeholder={t('Describe the requested change…', 'Jelaskan perubahan yang diminta…')}
              className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-3 text-base text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-brand-500 resize-none"
            />
          </div>

          {/* Fee notice */}
          <div className="flex items-center justify-between bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl px-4 py-3">
            <span className="text-2xs font-black text-amber-700 dark:text-amber-400">
              {t('Endorsement Fee', 'Biaya Endorsemen')}
            </span>
            <span className="ag-num text-sm font-black text-amber-700 dark:text-amber-400">
              {formatIDR(ENDORSEMENT_FEE)}
            </span>
          </div>

          <AgButton
            type="submit"
            disabled={submitting || !formOrderId}
            loading={submitting}
            className="w-full"
          >
            {submitting ? t('Submitting…', 'Mengirim…') : t('Submit Request', 'Kirim Permintaan')}
          </AgButton>
        </form>
      </AgBottomSheet>
    </div>
  );
};

export default AgentEndorsements;
