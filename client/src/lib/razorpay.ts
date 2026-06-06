import { api } from './api';

interface RpOrder {
  id: string;
  amount: number;
  currency: string;
  keyId: string;
  mock: boolean;
}

function loadScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as any).Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

/**
 * Runs the payment for a created backend payment record, then verifies it.
 * In dev (mock order) we skip the Razorpay UI and verify directly.
 */
export async function payAndVerify(opts: {
  paymentId: string;
  order: RpOrder;
  name: string;
  contact: string;
  email?: string;
}): Promise<{ success: boolean; reference?: string; bookingId?: string; type?: string }> {
  // Mock gateway → confirm immediately.
  if (opts.order.mock || opts.order.id.startsWith('order_mock_')) {
    const { data } = await api.post('/payments/verify', { paymentId: opts.paymentId });
    return { success: data.success, reference: data.reference, bookingId: data.bookingId, type: data.type };
  }

  const ok = await loadScript();
  if (!ok) throw new Error('Failed to load payment gateway');

  return new Promise((resolve, reject) => {
    const rzp = new (window as any).Razorpay({
      key: opts.order.keyId,
      amount: opts.order.amount,
      currency: opts.order.currency,
      name: 'F Bar by FTV',
      description: 'Booking payment',
      order_id: opts.order.id,
      prefill: { name: opts.name, contact: opts.contact, email: opts.email },
      theme: { color: '#c8a96e' },
      handler: async (res: any) => {
        try {
          const { data } = await api.post('/payments/verify', {
            paymentId: opts.paymentId,
            razorpayOrderId: res.razorpay_order_id,
            razorpayPaymentId: res.razorpay_payment_id,
            razorpaySignature: res.razorpay_signature,
          });
          resolve({ success: data.success, reference: data.reference, bookingId: data.bookingId, type: data.type });
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: () => reject(new Error('Payment cancelled')) },
    });
    rzp.open();
  });
}
