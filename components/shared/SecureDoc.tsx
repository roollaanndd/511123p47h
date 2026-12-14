import React, { useEffect, useState } from 'react';
import { resolveDocumentUrl } from '../../services/supabaseService';
import { safeDocumentHref, safeDocumentImageSrc } from '../../services/safeDocUrl';

/* ─── Private-storage document access ────────────────────────────────────────
   policy-documents and agent-docs are private buckets (KTP scans, full policy
   PDFs). The stored *_url fields still hold the old public-style URL string —
   resolveDocumentUrl() swaps it for a short-lived signed URL at view time so
   nothing sensitive is reachable via a guessed/leaked static link. */

const ALLOWED_IMAGE_MIME = /^image\/(png|jpe?g|webp|gif|heic|heif)$/i;

export const SecureDocLink: React.FC<{
  url: string;
  className?: string;
  children: React.ReactNode;
}> = ({ url, className, children }) => {
  const [loading, setLoading] = useState(false);

  const open = async () => {
    setLoading(true);
    const resolved = await resolveDocumentUrl(url).finally(() => setLoading(false));
    const href = safeDocumentHref(resolved);
    if (href) window.open(href, '_blank', 'noopener,noreferrer');
  };

  return (
    <button type="button" onClick={open} disabled={loading} className={className}>
      {children}
    </button>
  );
};

export const SecureDocImage: React.FC<{
  url: string;
  alt: string;
  className?: string;
}> = ({ url, alt, className }) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let mintedUrl: string | null = null;
    const controller = new AbortController();

    resolveDocumentUrl(url)
      .then(async (resolved) => {
        const safe = safeDocumentImageSrc(resolved);
        if (!safe || cancelled) return;
        const res = await fetch(safe, { signal: controller.signal, credentials: 'omit' });
        if (!res.ok || cancelled) return;
        const rawBlob = await res.blob();
        if (cancelled) return;
        // Reject SVG/HTML payloads even if served under an image extension.
        const mime = (rawBlob.type || 'image/jpeg').split(';')[0].trim();
        if (!ALLOWED_IMAGE_MIME.test(mime)) return;
        const safeBlob = new Blob([rawBlob], { type: mime });
        mintedUrl = URL.createObjectURL(safeBlob);
        if (!cancelled) setObjectUrl(mintedUrl);
      })
      .catch(() => {
        if (!cancelled) setObjectUrl(null);
      });

    return () => {
      cancelled = true;
      controller.abort();
      if (mintedUrl) URL.revokeObjectURL(mintedUrl);
    };
  }, [url]);

  if (!objectUrl) return <div className={className} />;
  return <img loading="lazy" src={objectUrl} alt={alt} className={className} />;
};
