// Ikon kertas berlapis Agent App untuk menu portal (rel, menu bawah, cari).
import React from 'react';
import PaperIcon, { type PaperIconName } from '../../agent/ui/PaperIcon';
import '../../../src/styles/agent-icons.css';

export type IkonMenu = React.ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string }>;

const simpanan = new Map<PaperIconName, IkonMenu>();

/**
 * Komponen ikon per nama, selalu objek yang sama supaya React tidak memasang
 * ulang gambarnya. Gambar kertas punya tepi kosong, jadi sedikit diperbesar.
 */
export function ikonKertas(name: PaperIconName): IkonMenu {
  const ada = simpanan.get(name);
  if (ada) return ada;
  const Ikon: IkonMenu = ({ size = 20, className }) => (
    <PaperIcon name={name} size={Math.round(Number(size) * 1.3)} className={className} />
  );
  Ikon.displayName = `Kertas(${name})`;
  simpanan.set(name, Ikon);
  return Ikon;
}

export { PaperIcon, type PaperIconName };
