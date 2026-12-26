// Menampung lembar yang diminta partnerReady.ts, di atas layar yang sedang
// dipakai (v2.93.0). Dipasang sekali di AgentPortal.
import React, { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { Language } from '../../../types';
import { recordTcAcceptance, updateAgentProfile } from '../../../services/supabaseService';
import { cacheTcAcceptedId } from '../../../services/tnc';
import type { AccountTrustProfile } from '../../../services/agentOnboardingChecklist';
import { PartnerButton, PartnerSheet } from '../auth/PartnerShell';
import ContactSheet from './ContactSheet';
import { orderNeeds, PartnerReadyContext, type PartnerContact, type PartnerReady } from './partnerReady';

// Membawa teks perjanjian lengkap, jadi dimuat hanya saat perlu.
const OrderAgreementSheet = lazy(() => import('./OrderAgreementSheet'));

export interface TrustSnapshot { pending: boolean; canOrder: boolean; profile: AccountTrustProfile | null }

type Sheet =
  | { kind: 'agreement'; then: () => void }
  | { kind: 'phone'; then: () => void }
  | { kind: 'operator' }
  | { kind: 'contact'; then: (c: PartnerContact) => void };

interface Props {
  agent: any;
  lang: Language;
  agreementOk: boolean | null;
  trust: TrustSnapshot;
  /** Baca ulang status akun dari server setelah datanya berubah. */
  onRefresh: () => Promise<TrustSnapshot | null>;
  onAgreed: () => void;
  onContactSaved: (c: Partial<PartnerContact>) => void;
  children: React.ReactNode;
}

/** Dibuka dari kartu "Lengkapi akun": tidak ada yang dilanjutkan setelahnya. */
const noop = () => {};

export const PartnerReadyProvider: React.FC<Props> = ({ agent, lang, agreementOk, trust, onRefresh, onAgreed, onContactSaved, children }) => {
  const t = useCallback((en: string, id: string) => (lang === Language.EN ? en : id), [lang]);
  const agentId = String(agent?.id ?? agent?.supabaseId ?? '');
  const phone = trust.profile ? String(trust.profile.phone ?? '').trim() : undefined;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // "Kirim tanpa nomor" berlaku sampai aplikasi dibuka lagi.
  const [skipped, setSkipped] = useState(false);

  const contact = useMemo<PartnerContact>(() => ({ name: String(agent?.name ?? ''), phone: phone ?? '' }), [agent?.name, phone]);
  const needs = orderNeeds({ agreementOk, phone, pending: trust.pending, canOrder: trust.canOrder });
  const asksContact = phone === '' && !skipped;

  /** Setelah datanya masuk, server yang menentukan apakah ordernya sudah terbuka. */
  const proceed = async (then: () => void) => {
    const now = await onRefresh().catch(() => null);
    if (now && now.pending && !now.canOrder) { setSheet({ kind: 'operator' }); return; }
    setSheet(null);
    then();
  };

  const beforeOrder = useCallback((run: () => void) => {
    if (needs.agreement) setSheet({ kind: 'agreement', then: run });
    else if (needs.phone) setSheet({ kind: 'phone', then: run });
    else if (needs.operator) setSheet({ kind: 'operator' });
    else run();
  }, [needs.agreement, needs.phone, needs.operator]);
  const askContact = useCallback((run: (c: PartnerContact) => void) => {
    if (asksContact) setSheet({ kind: 'contact', then: run });
    else run(contact);
  }, [asksContact, contact]);

  const savePhone = async (value: string): Promise<boolean> => {
    const ok = await updateAgentProfile(agentId, { phone: value }).catch(() => false);
    if (ok) onContactSaved({ phone: value });
    return ok;
  };
  const finish = (then: () => void) => {
    if (then !== noop) { void proceed(then); return; }
    setSheet(null);
    void onRefresh().catch(() => null);
  };
  const complete = useCallback((what: 'agreement' | 'phone') => setSheet({ kind: what, then: noop }), []);

  const api = useMemo<PartnerReady>(() => ({ contact, beforeOrder, asksContact, askContact, complete }), [contact, beforeOrder, asksContact, askContact, complete]);

  return (
    <PartnerReadyContext.Provider value={api}>
      {children}

      {sheet?.kind === 'agreement' && (
        <Suspense fallback={null}>
          <OrderAgreementSheet
            agent={{ ...agent, phone: contact.phone || agent?.phone }} lang={lang}
            askPhone={phone === ''} termsAccepted={trust.profile?.tc_accepted === true}
            onSavePhone={savePhone}
            onAcceptTerms={async () => { const ref = await recordTcAcceptance(agentId); cacheTcAcceptedId(agentId); return ref; }}
            onDone={() => { onAgreed(); finish(sheet.then); }}
            onLater={() => setSheet(null)}
          />
        </Suspense>
      )}

      {sheet?.kind === 'phone' && (
        <ContactSheet
          lang={lang}
          title={t('Your WhatsApp number', 'Nomor WhatsApp Anda')}
          lead={t('For your clients and the operator to reach you.', 'Supaya nasabah dan operator bisa menghubungi Anda.')}
          action={t('Save', 'Simpan')}
          onSubmit={async c => { if (!await savePhone(c.phone)) return false; finish(sheet.then); return true; }}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet?.kind === 'contact' && (
        <ContactSheet
          lang={lang} name={contact.name}
          title={t('Where do clients reach you?', 'Nasabah menghubungi Anda ke mana?')}
          lead={t('Shown on your quotes. You fill this in once.', 'Tampil di penawaran. Cukup diisi sekali.')}
          action={t('Save and send', 'Simpan dan kirim')}
          onSubmit={c => {
            // WhatsApp dibuka di dalam ketukan yang sama; menunggu server dulu
            // membuat browser HP menganggapnya popup dan memblokirnya.
            const run = sheet.then;
            setSheet(null);
            run(c);
            return updateAgentProfile(agentId, c).then(ok => { if (ok) onContactSaved(c); return ok; }).catch(() => false);
          }}
          onClose={() => setSheet(null)}
          skip={{
            label: t('Send without a number', 'Kirim tanpa nomor'),
            run: () => { const run = sheet.then; setSkipped(true); setSheet(null); run(contact); },
          }}
        />
      )}

      {sheet?.kind === 'operator' && (
        <PartnerSheet
          title={t('An operator is reviewing your account', 'Operator sedang meninjau akun Anda')}
          lead={t('Your part is done. We will let you know as soon as you can create orders.', 'Bagian Anda sudah selesai. Kami beri tahu begitu Anda bisa membuat order.')}
          onClose={() => setSheet(null)} closeLabel={t('Close', 'Tutup')}
        >
          <p className="pa__tip pa__tip--gap">{t('Until then you can still calculate premiums and send quotes.', 'Sambil menunggu, Anda tetap bisa menghitung premi dan mengirim penawaran.')}</p>
          <PartnerButton onClick={() => setSheet(null)}>{t('Back to the quote', 'Kembali ke penawaran')}</PartnerButton>
        </PartnerSheet>
      )}
    </PartnerReadyContext.Provider>
  );
};

export default PartnerReadyProvider;
