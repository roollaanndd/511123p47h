import { supabase } from './supabaseService';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

export interface PaymentInvoiceResult {
  invoice_url: string;
  /** Provider reference (kept under the old column name; DOKU since v2.29.0). */
  xendit_invoice_id: string;
  external_id: string;
  status: string;
  provider?: 'DOKU' | 'XENDIT';
  reused?: boolean;
}

/** Edge function that creates the payment link (DOKU Checkout since v2.29.0). */
export const PAYMENT_LINK_FUNCTION = 'create-doku-invoice';

export async function createPaymentInvoice(params: {
  order_id: string;
  order_number: string;
  client_name: string;
  client_email?: string;
  client_phone?: string;
  product_name: string;
  total_premium: number;
}): Promise<PaymentInvoiceResult | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token ?? import.meta.env.VITE_SUPABASE_ANON_KEY as string;
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${PAYMENT_LINK_FUNCTION}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error('createPaymentInvoice error:', err);
      return null;
    }

    return (await res.json()) as PaymentInvoiceResult;
  } catch (err) {
    console.error('createPaymentInvoice error:', err);
    return null;
  }
}
