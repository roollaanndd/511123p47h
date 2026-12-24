import { useEffect, useState } from 'react';
import { isOnlinePaymentAvailable } from '../services/paymentService';

/** true hanya bila server menyatakan pembayaran online aktif. */
export function useOnlinePayment(): boolean {
  const [online, setOnline] = useState(false);
  useEffect(() => {
    let alive = true;
    void isOnlinePaymentAvailable().then((v) => { if (alive) setOnline(v); });
    return () => { alive = false; };
  }, []);
  return online;
}
