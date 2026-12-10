import React, { useState } from 'react';
import { ChevronRight, ArrowLeft } from 'lucide-react';
import { Language } from '../../types';
import VehicleUnderwritingWizard from './VehicleUnderwritingWizard';
import LifeInsuranceWizard from './LifeInsuranceWizard';
import TravelInsuranceWizard from '../TravelInsuranceWizard';
import PAInsuranceWizard from '../PAInsuranceWizard';
import MPARInsuranceWizard from '../MPARInsuranceWizard';
import { type SpClient } from '../../services/supabaseService';
import { AgentArtKeyframes, AgentHero, SpotMarket } from './AgentArt';
import { moduleIcon } from '../shared/ModuleIcon';

interface Props {
  agentId: string;
  agent: any;
  clients: SpClient[];
  lang: Language;
  onBack: () => void;
}

type ProductChoice = 'CAR' | 'MOTORCYCLE' | 'TRAVEL' | 'PA' | 'MPAR' | 'LIFE' | null;

const PRODUCTS = [
  {
    id: 'CAR' as const,
    icon: moduleIcon('car_protection'),
    label: 'Kendaraan Roda 4',
    desc: 'Comprehensive & TLO · OJK',
    badge: 'OJK',
    badgeColor: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  },
  {
    id: 'MOTORCYCLE' as const,
    icon: moduleIcon('car_protection'),
    label: 'Kendaraan Roda 2',
    desc: 'Comprehensive & TLO · OJK',
    badge: 'OJK',
    badgeColor: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  },
  {
    id: 'TRAVEL' as const,
    icon: moduleIcon('travel_safe'),
    label: 'Asuransi Perjalanan',
    desc: 'Domestik & Internasional',
    badge: null,
    badgeColor: '',
  },
  {
    id: 'PA' as const,
    icon: moduleIcon('personal_safety'),
    label: 'Kecelakaan Diri',
    desc: 'Umum & Pelajar',
    badge: null,
    badgeColor: '',
  },
  {
    id: 'MPAR' as const,
    icon: moduleIcon('item_shield'),
    label: 'Gadget / MPAR',
    desc: 'Elektronik & Gadget',
    badge: null,
    badgeColor: '',
  },
  {
    id: 'LIFE' as const,
    icon: moduleIcon('family_health'),
    label: 'Asuransi Jiwa',
    desc: 'Jiwa, Seumur Hidup & Unit Link',
    badge: null,
    badgeColor: '',
  },
];

const AgentBuyMarketplace: React.FC<Props> = ({ agentId, agent, clients, lang, onBack }) => {
  const [selected, setSelected] = useState<ProductChoice>(null);

  if (selected === 'CAR' || selected === 'MOTORCYCLE') {
    return (
      <VehicleUnderwritingWizard
        agentId={agentId}
        agent={agent}
        clients={clients}
        lang={lang}
        initialVehicleType={selected}
        onBack={() => setSelected(null)}
        onOrderCreated={() => setSelected(null)}
      />
    );
  }

  if (selected === 'LIFE') {
    return (
      <LifeInsuranceWizard
        agentId={agentId}
        agent={agent}
        lang={lang}
        onBack={() => setSelected(null)}
      />
    );
  }

  if (selected === 'TRAVEL') {
    return (
      <TravelInsuranceWizard
        currentUser={agent}
        lang={lang}
        onComplete={() => setSelected(null)}
      />
    );
  }

  if (selected === 'PA') {
    return (
      <PAInsuranceWizard
        currentUser={agent}
        lang={lang}
        onComplete={() => setSelected(null)}
      />
    );
  }

  if (selected === 'MPAR') {
    return (
      <MPARInsuranceWizard
        currentUser={agent}
        lang={lang}
        onComplete={() => setSelected(null)}
      />
    );
  }

  return (
    <div className="px-4 py-6 max-w-lg mx-auto space-y-5 font-sora">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center active:scale-90 motion-reduce:active:scale-100 transition-transform">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="font-black text-xl tracking-tight">Pilih Produk</h1>
          <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">Langsung mulai proses pembelian</p>
        </div>
      </div>

      {/* Hero banner */}
      <AgentArtKeyframes />
      <AgentHero
        title="Marketplace Produk"
        subtitle="Semua produk proteksi dengan tarif resmi OJK — siap dijual hari ini."
        art={<SpotMarket size={76} />}
      />

      {/* Product grid */}
      <div className="grid grid-cols-2 gap-3">
        {PRODUCTS.map(({ id, icon: Icon, label, desc, badge, badgeColor }) => (
          <button
            key={id}
            onClick={() => setSelected(id)}
            className="relative rounded-[1.75rem] overflow-hidden text-left bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-sm active:scale-95 motion-reduce:active:scale-100 hover:-translate-y-0.5 hover:border-slate-300 dark:hover:border-white/20 transition-all duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <div className="p-5 h-full flex flex-col gap-3">
              {badge && (
                <span className={`self-start text-2xs font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${badgeColor}`}>
                  {badge}
                </span>
              )}
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white flex items-center justify-center">
                <Icon size={36} />
              </div>
              <div>
                <p className="font-black text-slate-900 dark:text-white text-sm leading-snug">{label}</p>
                <p className="text-2xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium leading-tight">{desc}</p>
              </div>
              <div className="self-end">
                <ChevronRight size={14} className="text-slate-400 dark:text-white/40" />
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Info banner */}
      <div className="bg-slate-50 dark:bg-white/5 rounded-2xl px-4 py-3 text-[10px] text-slate-400 font-medium leading-relaxed">
        Pilih produk untuk memulai proses pembelian polis lengkap, termasuk survei kendaraan, upload dokumen, dan pembayaran.
      </div>
    </div>
  );
};

export default AgentBuyMarketplace;
