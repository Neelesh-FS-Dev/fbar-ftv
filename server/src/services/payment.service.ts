import crypto from 'crypto';
import { env } from '../config/env.js';
import { makeReference } from '../lib/ids.js';

export interface CreatedOrder {
  id: string;
  amount: number; // paise
  currency: string;
  keyId: string;
  mock: boolean;
}

let razorpay: import('razorpay') | null = null;
async function getRazorpay() {
  if (!env.razorpay.enabled) return null;
  if (!razorpay) {
    const { default: Razorpay } = await import('razorpay');
    razorpay = new Razorpay({ key_id: env.razorpay.keyId, key_secret: env.razorpay.keySecret }) as never;
  }
  return razorpay as unknown as import('razorpay');
}

/** Create a payment order. amountInr is whole rupees. */
export async function createOrder(amountInr: number, receipt?: string): Promise<CreatedOrder> {
  const amountPaise = Math.round(amountInr * 100);
  const rp = await getRazorpay();
  if (rp) {
    const order = await rp.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: receipt ?? makeReference('RCPT'),
    });
    return {
      id: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      keyId: env.razorpay.keyId,
      mock: false,
    };
  }
  // Mock gateway for local dev — generates a fake order id.
  return {
    id: `order_mock_${makeReference('M')}`,
    amount: amountPaise,
    currency: 'INR',
    keyId: 'rzp_test_mock',
    mock: true,
  };
}

/** Verify the Razorpay signature returned by checkout. Mock orders always pass. */
export function verifySignature(orderId: string, paymentId: string, signature: string): boolean {
  if (orderId.startsWith('order_mock_')) return true;
  if (!env.razorpay.enabled) return true;
  const expected = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return expected === signature;
}

export function verifyWebhook(body: string, signature: string): boolean {
  if (!env.razorpay.webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpay.webhookSecret)
    .update(body)
    .digest('hex');
  return expected === signature;
}

export async function refund(paymentId: string, amountInr?: number) {
  const rp = await getRazorpay();
  if (!rp || paymentId.startsWith('pay_mock')) {
    return { id: `rfnd_mock_${makeReference('R')}`, status: 'processed', mock: true };
  }
  return rp.payments.refund(paymentId, amountInr ? { amount: amountInr * 100 } : {});
}
