'use client';
import { useEffect, useState } from 'react';
import type { PublicAffiliateOffer } from '@/lib/affiliate-types';

export function useAffiliateOffers() {
  const [offers, setOffers] = useState<PublicAffiliateOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let disposed = false;
    let controller: AbortController | undefined;
    async function refresh() {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      try {
        const response = await fetch('/api/affiliates', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw Error('unavailable');
        const data = await response.json();
        if (!disposed) { setOffers(data.offers); setUnavailable(false); }
      } catch (error) {
        if (!disposed && !(error instanceof DOMException && error.name === 'AbortError')) {
          setOffers([]); setUnavailable(true);
        }
      } finally { if (!disposed) setLoading(false); }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { disposed = true; controller?.abort(); clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  return { offers, loading, unavailable };
}
