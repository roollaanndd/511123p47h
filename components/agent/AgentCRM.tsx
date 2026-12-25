import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus, Pencil, Trash2, RefreshCw, Download, MessageCircle,
  Phone, Mail, MapPin, FileText, ChevronRight, User, AlertCircle
} from 'lucide-react';
import { Language } from '../../types';
import {
  getAgentClients, addClient, updateClient, deleteClient, getAgentPolicies,
  type SpClient, type SpPolicy
} from '../../services/supabaseService';
import { safeWhatsAppUrl, sanitizeCsvCell } from '../../services/agentSecurity';
import { waNumber } from '../../services/quickQuote';
import { formatIDR } from '../car-wizard/WizardUI';
import { AgentArtKeyframes, AgentHero } from './AgentArt';
import { AgArt } from './ui/art';
import { AgBottomSheet, AgButton, AgEmpty, AgListSkeleton, AgLoadError, AgSearchInput, AgSegmentedTabs, type AgTabOption } from './ui/kit';

interface Props {
  agentId: string;
  lang: Language;
  onSelectClient?: (client: SpClient) => void;
  onQuoteForClient?: (client: SpClient) => void;
}

type FilterStatus = 'ALL' | 'PROSPECT' | 'ACTIVE' | 'INACTIVE';

const statusColors: Record<string, string> = {
  ACTIVE: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  PROSPECT: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  INACTIVE: 'bg-ds-card2 text-ds-ink3',
};

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  ktp: '',
  address: '',
  occupation: '',
  status: 'PROSPECT' as SpClient['status'],
  notes: '',
};

const AgentCRM: React.FC<Props> = ({ agentId, lang, onSelectClient, onQuoteForClient }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [clients, setClients] = useState<SpClient[]>([]);
  const [policies, setPolicies] = useState<SpPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('ALL');

  // Detail modal
  const [selectedClient, setSelectedClient] = useState<SpClient | null>(null);

  // Add/edit sheet
  const [showSheet, setShowSheet] = useState(false);
  const [editingClient, setEditingClient] = useState<SpClient | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<SpClient | null>(null);

  const loadData = useCallback(async () => {
    if (!agentId) return;
    setLoading(true);
    try {
      const [c, p] = await Promise.all([
        getAgentClients(agentId, true),
        getAgentPolicies(agentId),
      ]);
      setClients(c);
      setPolicies(p);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => { loadData(); }, [loadData]);

  const filterOptions: Array<AgTabOption<FilterStatus>> = useMemo(() => [
    { id: 'ALL',      label: t('All', 'Semua'),            count: clients.length },
    { id: 'PROSPECT', label: t('Prospects', 'Prospek'),    count: clients.filter(c => c.status === 'PROSPECT').length },
    { id: 'ACTIVE',   label: t('Active', 'Aktif'),         count: clients.filter(c => c.status === 'ACTIVE').length },
    { id: 'INACTIVE', label: t('Inactive', 'Tidak aktif'), count: clients.filter(c => c.status === 'INACTIVE').length },
  ], [clients, lang]);

  const filtered = clients.filter(c => {
    const matchFilter = filter === 'ALL' || c.status === filter;
    const q = search.trim().toLowerCase();
    const matchSearch = !q || c.name.toLowerCase().includes(q) || (c.phone ?? '').includes(q) || (c.email ?? '').toLowerCase().includes(q);
    return matchFilter && matchSearch;
  });

  // Kode status server diterjemahkan sebelum tampil.
  const clientStatus: Record<string, string> = {
    PROSPECT: t('Prospect', 'Prospek'), ACTIVE: t('Active', 'Aktif'), INACTIVE: t('Inactive', 'Tidak aktif'),
  };
  const policyStatus: Record<string, string> = {
    ACTIVE: t('Active', 'Aktif'), PENDING: t('Pending', 'Menunggu'), EXPIRED: t('Expired', 'Berakhir'),
    CANCELLED: t('Cancelled', 'Batal'),
  };
  const policyType: Record<string, string> = {
    CAR: t('Auto', 'Mobil'), MOTORCYCLE: t('Motorcycle', 'Motor'), TRAVEL: t('Travel', 'Perjalanan'),
    PA: t('Personal Acc.', 'Kecelakaan Diri'), MPAR: t('Gadget', 'Gadget'),
  };

  // Order menyimpan klien sebagai nama dan nomor HP, bukan id klien di daftar
  // ini, jadi nomor HP yang dipakai; nama hanya bila salah satunya tak bernomor.
  const policiesByClient = useMemo(() => {
    const plain = (name?: string) => (name ?? '').trim().toLowerCase();
    return new Map(clients.map(c => {
      const phone = waNumber(c.phone ?? '');
      return [c.id, policies.filter(p => {
        if (p.client_id && p.client_id === c.id) return true;
        const other = waNumber(p.client_phone ?? '');
        return phone && other ? phone === other : plain(c.name) !== '' && plain(c.name) === plain(p.client_name);
      })] as const;
    }));
  }, [clients, policies]);
  const clientPolicies = (clientId: string) => policiesByClient.get(clientId) ?? [];
  const clientPremiumTotal = (clientId: string) => clientPolicies(clientId).reduce((s, p) => s + p.premium, 0);

  const openAdd = () => {
    setEditingClient(null);
    setForm({ ...EMPTY_FORM });
    setFormError('');
    setShowSheet(true);
  };

  const openEdit = (client: SpClient, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingClient(client);
    setForm({
      name: client.name,
      phone: client.phone,
      email: client.email ?? '',
      ktp: client.ktp ?? '',
      address: client.address ?? '',
      occupation: client.occupation ?? '',
      status: client.status,
      notes: client.notes ?? '',
    });
    setFormError('');
    setShowSheet(true);
    setSelectedClient(null);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) { setFormError(t('Name is required.', 'Nama wajib diisi.')); return; }
    if (!form.phone.trim()) { setFormError(t('Phone is required.', 'No. HP wajib diisi.')); return; }
    setSubmitting(true);
    setFormError('');
    try {
      if (editingClient) {
        const updated = await updateClient(editingClient.id, form);
        if (updated) {
          setClients(prev => prev.map(c => c.id === editingClient.id ? updated : c));
        }
      } else {
        const created = await addClient({ ...form, agent_id: agentId });
        if (created) {
          setClients(prev => [created, ...prev]);
        }
      }
      setShowSheet(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const ok = await deleteClient(deleteTarget.id);
    if (ok) {
      setClients(prev => prev.filter(c => c.id !== deleteTarget.id));
      if (selectedClient?.id === deleteTarget.id) setSelectedClient(null);
    }
    setDeleteTarget(null);
  };

  const exportClientsCsv = () => {
    const header = ['Nama', 'No HP', 'Email', 'Status', 'Jumlah Polis', 'Total Premi (IDR)'].map(h => sanitizeCsvCell(h, true)).join(',');
    const rows = filtered.map(c => [
      c.name,
      c.phone,
      c.email ?? '',
      c.status,
      clientPolicies(c.id).length,
      clientPremiumTotal(c.id),
    ].map(v => sanitizeCsvCell(v)).join(','));
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SurePath-Klien-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const initials = (name: string) => name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

  // SurePath Clear: one neutral ink avatar instead of a rainbow palette.
  const avatarColors = ['bg-slate-700 dark:bg-white/15'];
  const avatarColor = (name: string) => avatarColors[name.charCodeAt(0) % avatarColors.length];

  const selectedWaUrl = selectedClient
    ? safeWhatsAppUrl(selectedClient.phone, `Halo ${selectedClient.name}, saya mitra SurePath Anda. Ada yang bisa saya bantu terkait perlindungan asuransi Anda?`)
    : null;
  const selectedTel = selectedClient?.phone ? `tel:${selectedClient.phone.replace(/[^\d+]/g, '')}` : null;

  return (
    <div className="sp-agent-crm min-h-screen pb-28">

      {/* Kepala bergambar, hanya saat ada isinya: layar kosong punya gambar sendiri. */}
      {(loading || clients.length > 0) && <div className="px-4 pt-4">
        <AgentArtKeyframes />
        <AgentHero
          title={t('Client Book', 'Buku Klien')}
          subtitle={t('Contacts, status, and policy history for every client.', 'Kontak, status, dan riwayat polis setiap klien.')}
          art={<AgArt name="hero-clients" width={152} className="ag-herocard__art" />}
          tone="jade"
        />
      </div>}

      {/* Alat pencarian baru berguna setelah ada klien di daftar. */}
      {(loading || clients.length > 0) && (
      <div className="px-4 mt-5">
        {/* Search */}
        <AgSearchInput
          value={search}
          onChange={setSearch}
          placeholder={t('Search clients…', 'Cari klien…')}
          className="mb-3"
        />

        {/* Animated Filter Chips */}
        <AgSegmentedTabs
          options={filterOptions}
          value={filter}
          onChange={setFilter}
          layoutId="ag-crm-filter"
          className="mb-3"
        />

        {/* Count + Actions */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-ds-ink2">
            {filtered.length} {t('clients', 'klien')}
          </p>
          <div className="flex items-center gap-2">
            {filtered.length > 0 && (
              <button type="button" onClick={exportClientsCsv} className="ag-press flex items-center gap-1 text-xs font-bold text-brand-700 dark:text-brand-300 hover:opacity-80">
                <Download size={12} /> CSV
              </button>
            )}
            <button type="button" onClick={loadData} className="ag-press flex items-center gap-1.5 text-xs font-bold text-ds-ink3 hover:text-brand-700 dark:hover:text-brand-300 transition-colors">
              <RefreshCw size={12} className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
              {t('Refresh', 'Perbarui')}
            </button>
            {/* v2.9.0 — menggantikan tombol "+" mengambang yang tertimpa dock dan Pathy. */}
            <button type="button" onClick={openAdd} className="ag-btn ag-btn--spark ag-btn--sm ag-press" style={{ ['--ag-icon-accent' as string]: '#fff' }}>
              <Plus size={15} strokeWidth={2.6} />
              {t('Add client', 'Tambah klien')}
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Client List */}
      <div className="ag-stagger px-4 pt-4 pb-3 space-y-3">
        {loading ? (
          <AgListSkeleton label={t('Loading clients…', 'Memuat klien…')} />
        ) : loadError && clients.length === 0 ? (
          <AgLoadError
            title={t('Clients could not be loaded', 'Daftar klien belum bisa dimuat')}
            body={t('Check your connection, then try again.', 'Periksa koneksi internet, lalu coba lagi.')}
            retryLabel={t('Try again', 'Coba lagi')}
            onRetry={() => void loadData()}
          />
        ) : clients.length === 0 ? (
          <div className="ag-glass overflow-hidden">
            <AgEmpty
              scene="klien"
              title={t('No clients yet', 'Belum ada klien')}
              body={t('Save a client once, then quotes, claims, and renewals start from here.', 'Simpan kontak nasabah sekali saja. Penawaran, klaim, dan perpanjangan tinggal dimulai dari sini.')}
              action={{ label: t('Add client', 'Tambah klien'), icon: 'plus', onClick: openAdd }}
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="ag-glass overflow-hidden">
            <AgEmpty
              icon="search"
              title={t('No clients found', 'Klien tidak ditemukan')}
              body={t('Try another name or number, or show every client.', 'Coba nama atau nomor lain, atau tampilkan semua klien.')}
              action={{ label: t('Show all', 'Tampilkan semua'), onClick: () => { setSearch(''); setFilter('ALL'); } }}
            />
          </div>
        ) : (
          filtered.map(client => {
            const pols = clientPolicies(client.id);
            const total = clientPremiumTotal(client.id);
            return (
              <div
                key={client.id}
                role="button"
                tabIndex={0}
                onClick={() => { setSelectedClient(client); onSelectClient?.(client); }}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedClient(client); onSelectClient?.(client); } }}
                className="ag-press sp-glass rounded-2xl p-4 flex items-center gap-3 transition cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                  {initials(client.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-ds-ink truncate">{client.name}</p>
                    <span className={`text-2xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${statusColors[client.status]}`}>
                      {clientStatus[client.status] ?? client.status}
                    </span>
                  </div>
                  <p className="text-xs text-ds-ink3 mt-0.5">{client.phone}</p>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-2xs text-ds-ink3 font-bold">{pols.length} {t('pols', 'polis')}</span>
                    {total > 0 && <span className="text-2xs text-ds-ink font-bold">{formatIDR(total)}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    aria-label={t('Edit client', 'Edit klien')}
                    onClick={(e) => openEdit(client, e)}
                    className="ag-press w-8 h-8 rounded-xl bg-ds-card2 flex items-center justify-center hover:bg-brand-50 dark:hover:bg-brand-500/15 transition-colors"
                  >
                    <Pencil size={13} className="text-ds-ink3" />
                  </button>
                  <ChevronRight size={16} className="text-ds-ink3" />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ─── Client Detail Sheet (animated) ─── */}
      <AgBottomSheet
        open={!!selectedClient}
        onClose={() => setSelectedClient(null)}
        title={selectedClient?.name}
        subtitle={selectedClient?.phone}
      >
        {selectedClient && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className={`w-12 h-12 rounded-2xl ${avatarColor(selectedClient.name)} flex items-center justify-center shrink-0`}>
                <span className="text-white font-bold text-base">{initials(selectedClient.name)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <span className={`text-2xs font-bold px-2.5 py-1 rounded-full ${statusColors[selectedClient.status]}`}>
                  {clientStatus[selectedClient.status] ?? selectedClient.status}
                </span>
              </div>
            </div>

            {/* 1-tap Contact Bar */}
            {(selectedWaUrl || selectedTel) && (
              <div className="grid grid-cols-2 gap-2.5">
                {selectedWaUrl && (
                  <a
                    href={selectedWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ag-btn ag-btn--primary ag-btn--sm ag-press"
                  >
                    <MessageCircle size={15} />
                    WhatsApp
                  </a>
                )}
                {selectedTel && (
                  <a
                    href={selectedTel}
                    className="ag-btn ag-btn--glass ag-btn--sm ag-press"
                  >
                    <Phone size={15} />
                    {t('Call', 'Telepon')}
                  </a>
                )}
              </div>
            )}

            {/* Info */}
            <div className="bg-ds-card2 rounded-2xl border border-ds-border p-4 space-y-3">
              {selectedClient.phone && (
                <div className="flex items-center gap-2 text-sm">
                  <Phone size={14} className="text-ds-ink3" />
                  <span className="font-medium text-ds-ink">{selectedClient.phone}</span>
                </div>
              )}
              {selectedClient.email && (
                <div className="flex items-center gap-2 text-sm">
                  <Mail size={14} className="text-ds-ink3" />
                  <span className="font-medium text-ds-ink">{selectedClient.email}</span>
                </div>
              )}
              {selectedClient.address && (
                <div className="flex items-center gap-2 text-sm">
                  <MapPin size={14} className="text-ds-ink3" />
                  <span className="font-medium text-ds-ink">{selectedClient.address}</span>
                </div>
              )}
              {selectedClient.occupation && (
                <div className="flex items-center gap-2 text-sm">
                  <User size={14} className="text-ds-ink3" />
                  <span className="font-medium text-ds-ink">{selectedClient.occupation}</span>
                </div>
              )}
              {selectedClient.notes && (
                <div className="pt-2 border-t border-ds-border">
                  <p className="text-2xs font-bold text-ds-ink3 mb-1">{t('Notes', 'Catatan')}</p>
                  <p className="text-sm text-ds-ink">{selectedClient.notes}</p>
                </div>
              )}
            </div>

            {/* Policies */}
            <div>
              <p className="text-xs font-semibold text-ds-ink2 mb-2">
                {t('Policies', 'Polis')} ({clientPolicies(selectedClient.id).length})
              </p>
              {clientPolicies(selectedClient.id).length === 0 ? (
                <p className="text-ds-ink3 text-sm font-medium py-2">
                  {t('No policies yet.', 'Belum ada polis.')}
                </p>
              ) : (
                <div className="space-y-2">
                  {clientPolicies(selectedClient.id).map(pol => (
                    <div key={pol.id} className="flex items-center justify-between bg-ds-card2 border border-ds-border rounded-xl px-4 py-3">
                      <div>
                        <p className="font-bold text-sm text-ds-ink">{pol.policy_number ?? pol.type}</p>
                        <p className="text-xs text-ds-ink3">{policyType[pol.type] ?? pol.type} · {policyStatus[pol.status] ?? pol.status}</p>
                      </div>
                      <p className="font-bold text-sm text-ds-ink">{formatIDR(pol.premium)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Primary CTA: 1-tap quote for this client */}
            {onQuoteForClient && (
              <AgButton
                variant="spark"
                onClick={() => {
                  const target = selectedClient;
                  setSelectedClient(null);
                  onQuoteForClient(target);
                }}
                className="w-full"
              >
                <FileText size={15} />
                {t('Create Quote for This Client', 'Buat Penawaran untuk Klien Ini')}
              </AgButton>
            )}

            {/* Actions */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={(e) => openEdit(selectedClient, e)}
                className="ag-press py-3 rounded-2xl border border-ds-border bg-ds-card2 text-xs font-bold text-ds-ink flex items-center justify-center gap-2"
              >
                <Pencil size={14} />
                {t('Edit', 'Edit')}
              </button>
              <button
                type="button"
                onClick={() => { setDeleteTarget(selectedClient); setSelectedClient(null); }}
                className="ag-press py-3 rounded-2xl bg-ds-red-lt text-ds-red text-xs font-bold flex items-center justify-center gap-2"
              >
                <Trash2 size={14} />
                {t('Delete', 'Hapus')}
              </button>
            </div>
          </div>
        )}
      </AgBottomSheet>

      {/* ─── Add / Edit Sheet (animated) ─── */}
      <AgBottomSheet
        open={showSheet}
        onClose={() => setShowSheet(false)}
        title={editingClient ? t('Edit Client', 'Edit Klien') : t('Add Client', 'Tambah Klien')}
        maxHeightClass="max-h-[90dvh]"
      >
        <div className="space-y-4">
          {formError && (
            <div role="alert" className="flex items-center gap-2 bg-ds-red-lt text-ds-red rounded-2xl px-4 py-3 text-sm font-bold">
              <AlertCircle size={14} />
              {formError}
            </div>
          )}

          <div className="space-y-3">
            {[
              { key: 'name', label: t('Full Name *', 'Nama Lengkap *'), type: 'text', required: true },
              { key: 'phone', label: t('Phone *', 'No. HP *'), type: 'tel', required: true },
              { key: 'email', label: t('Email', 'Email'), type: 'email', required: false },
              { key: 'ktp', label: t('KTP Number', 'No. KTP'), type: 'text', required: false },
              { key: 'address', label: t('Address', 'Alamat'), type: 'text', required: false },
              { key: 'occupation', label: t('Occupation', 'Pekerjaan'), type: 'text', required: false },
            ].map(field => (
              <div key={field.key}>
                <label className="text-xs font-semibold text-ds-ink2 mb-1.5 block">
                  {field.label}
                </label>
                <input
                  type={field.type}
                  value={(form as any)[field.key]}
                  onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))}
                  className="w-full bg-ds-card2 border border-ds-border rounded-xl px-4 py-3 text-base font-medium text-ds-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                />
              </div>
            ))}

            {/* Status */}
            <div>
              <label className="text-xs font-semibold text-ds-ink2 mb-1.5 block">
                {t('Status', 'Status')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['PROSPECT', 'ACTIVE'] as SpClient['status'][]).map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setForm(f => ({ ...f, status: s }))}
                    className={`ag-press py-2.5 rounded-2xl text-xs font-bold transition ${
                      form.status === s
                        ? 'bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950 shadow-ds-sm'
                        : 'bg-ds-card2 border border-ds-border text-ds-ink3'
                    }`}
                  >
                    {clientStatus[s] ?? s}
                  </button>
                ))}
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="text-xs font-semibold text-ds-ink2 mb-1.5 block">
                {t('Notes', 'Catatan')}
              </label>
              <textarea
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                rows={3}
                className="w-full bg-ds-card2 border border-ds-border rounded-xl px-4 py-3 text-base font-medium text-ds-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40 resize-none"
              />
            </div>
          </div>

          <AgButton
            variant="primary"
            onClick={handleSubmit}
            loading={submitting}
            disabled={submitting}
            className="w-full"
          >
            {submitting
              ? t('Saving…', 'Menyimpan…')
              : editingClient
                ? t('Save Changes', 'Simpan Perubahan')
                : t('Add Client', 'Tambah Klien')
            }
          </AgButton>
        </div>
      </AgBottomSheet>

      {/* ─── Delete Confirm ─── */}
      <AgBottomSheet
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={t('Delete Client?', 'Hapus Klien?')}
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-ds-ink2 text-sm">
              {t(`Are you sure you want to delete ${deleteTarget.name}? This cannot be undone.`, `Yakin ingin menghapus ${deleteTarget.name}? Tindakan ini tidak bisa dibatalkan.`)}
            </p>
            <div className="flex gap-3">
              <AgButton variant="glass" onClick={() => setDeleteTarget(null)} className="flex-1">
                {t('Cancel', 'Batal')}
              </AgButton>
              <button
                type="button"
                onClick={handleDelete}
                className="ag-press flex-1 py-3 rounded-2xl bg-ds-red text-white font-bold text-sm shadow-ds-sm"
              >
                {t('Delete', 'Hapus')}
              </button>
            </div>
          </div>
        )}
      </AgBottomSheet>
    </div>
  );
};

export default AgentCRM;
