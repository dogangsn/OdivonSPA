import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../core/http/api.service';

export type BillingCycle = 'monthly' | 'yearly';

/** One Odivon plan with its current TL price; `null` = that cycle is not sold. */
export interface SaasPlan {
  id: string;
  name: string;
  monthly: number | null;
  yearly: number | null;
}

export interface SaasPricing {
  currency: 'TRY';
  updatedAt: string | Date | null;
  plans: SaasPlan[];
}

/** Buyer details PayTR asks for on the subscription payment. */
export interface CheckoutBuyer {
  name: string;
  surname: string;
  identityNumber: string;
  email: string;
  gsmNumber: string;
  address: string;
  city: string;
}

export type PaymentStatus = 'initializing' | 'pending' | 'succeeded' | 'failed' | 'abandoned';

export interface PaymentSession {
  id: string;
  provider: 'paytr' | 'iyzico';
  status: PaymentStatus;
  amountKurus: number;
  paymentPageUrl: string | null;
  planId?: string | null;
  billingCycle?: BillingCycle | null;
  mode?: 'sandbox' | 'live';
  errorMessage?: string;
}

export interface SaasPayment {
  id: string;
  receiptNo: string;
  planId: string;
  billingCycle: BillingCycle;
  amountKurus: number;
  mode: 'sandbox' | 'live';
  periodStartsAt: Date;
  periodEndsAt: Date;
  paidAt: Date;
}

/**
 * Odivon subscription through Main API: prices come from the platform price list
 * (`/public/saas-pricing?product=spa`), payment runs on Odivon's PayTR account
 * (`/payments/saas-orders` + `/payments/checkout`), and PayTR's notification extends the tenant.
 */
@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  private readonly api = inject(ApiService);

  pricing(): Promise<SaasPricing> {
    return this.api.get<SaasPricing>('/public/saas-pricing', { product: 'spa' });
  }

  history(): Promise<SaasPayment[]> {
    return this.api.get<SaasPayment[]>('/saas-billing/payments');
  }

  /** Opens an order at the server's price, then the PayTR payment page for it. */
  async startCheckout(planId: string, billingCycle: BillingCycle, buyer: CheckoutBuyer): Promise<PaymentSession> {
    const order = await this.api.post<{ id: string }>('/payments/saas-orders', { planId, billingCycle });
    return this.api.post<PaymentSession>('/payments/checkout', {
      source: 'saas_subscription',
      sourceId: order.id,
      ...buyer,
      country: 'Turkey',
    });
  }

  session(id: string): Promise<PaymentSession> {
    return this.api.get<PaymentSession>(`/payments/sessions/${encodeURIComponent(id)}`);
  }
}

export const PLAN_LABELS: Record<string, string> = {
  starter: 'Başlangıç',
  pro: 'Profesyonel',
  enterprise: 'Kurumsal',
};

