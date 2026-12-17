import { FirestoreDate } from './common.model';

export interface Tenant {
  name: string;
  plan: 'trial' | 'standard' | 'pro';
  active: boolean;
  createdAt: FirestoreDate;
  settings?: {
    timezone?: string;
    currency?: string;
    workDayStart?: string; // "08:00"
    workDayEnd?: string; // "22:00"
  };
}

/** Tenant and spa role of the signed-in user, as returned by Main API `GET /spa/me`. */
export interface TenantClaims {
  tenantId: string;
  role: 'admin' | 'reception' | 'therapist';
}

/**
 * Odivon subscription of the spa, from Main API `GET /spa/me` (`subscription`). Main API closes
 * every spa data route with 402 `SUBSCRIPTION_REQUIRED` once `membershipStatus` is `expired`.
 */
export interface SubscriptionState {
  membershipStatus: 'trial' | 'active' | 'expired' | 'cancelled' | string;
  /** Trial end for trials, paid period end otherwise. */
  subscriptionEndsAt: Date | null;
  /** Paid period end + grace days; access closes after it. */
  graceEndsAt: Date | null;
  inGrace: boolean;
  planId: string | null;
  billingCycle: 'monthly' | 'yearly' | null;
  trialEndsAt: Date | null;
  graceDays: number;
  /** Calendar days until `subscriptionEndsAt` (negative once it has passed). */
  daysLeft: number | null;
}
