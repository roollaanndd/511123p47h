// Gambar unggahan admin (Icon Manager) untuk satu id, bila ada.
// Dipakai ikon DNA di semua portal agar unggahan admin tetap menang.
import { useEffect, useState } from 'react';
import { getPortalIconMap, subscribePortalIcons } from '../../../services/portalIcons';

export function useAdminIcon(id: string | undefined): string | undefined {
  const [src, setSrc] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!id) return undefined;
    const unsubscribe = subscribePortalIcons(map => setSrc(map[id]));
    getPortalIconMap().catch(() => {});
    return () => { unsubscribe(); };
  }, [id]);
  return id ? src : undefined;
}
