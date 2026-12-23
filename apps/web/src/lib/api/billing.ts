import { apiFetch, ApiError } from '@/lib/api/client';
import {
  subscriptionResponseSchema,
  billingHistorySchema,
  subscribeResponseSchema,
  portalResponseSchema,
  scholarshipApplyResponseSchema,
  type SubscriptionResponse,
  type BillingHistory,
  type SubscribeInput,
  type SubscribeResponse,
  type PortalResponse,
  type ScholarshipApplyInput,
  type ScholarshipApplyResponse,
  type Payment,
  type Tier,
} from '@/lib/schemas/billing';

/** Catálogo de tiers de demo — coherente con billing-svc (RF-74). */
function demoSubscription(): SubscriptionResponse {
  return {
    subscription: {
      id: '00000000-0000-4000-8000-000000000001',
      user_id: '00000000-0000-4000-8000-000000000000',
      tier_code: 'free',
      status: 'active',
      current_period_start: null,
      current_period_end: null,
      cancel_at_period_end: false,
      trial_end: null,
    },
    tier: {
      code: 'free',
      name: 'Free',
      price_monthly: 0,
      price_annually: 0,
      features: { daily_review_cap: 30, simulacros_per_week: 1, analytics: false, export: false },
      is_active: true,
    },
  };
}

function demoPayments(): Payment[] {
  return [
    {
      id: '00000000-0000-4000-8000-000000000010',
      amount: 0,
      currency: 'EUR',
      status: 'succeeded',
      invoice_url: null,
      created_at: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ];
}

/** Tiers disponibles mostrados en la página de billing (estáticos, coherentes con RF-74). */
export const AVAILABLE_TIERS: Tier[] = [
  {
    code: 'free',
    name: 'Free',
    price_monthly: 0,
    price_annually: 0,
    features: {
      daily_review_cap: 30,
      simulacros_per_week: 1,
      analytics: false,
      export: false,
    },
    is_active: true,
  },
  {
    code: 'premium',
    name: 'Premium',
    price_monthly: 14.99,
    price_annually: 119.99,
    features: {
      daily_review_cap: -1,
      simulacros_per_week: -1,
      analytics: true,
      export: true,
    },
    is_active: true,
  },
  {
    code: 'pro',
    name: 'Pro',
    price_monthly: 24.99,
    price_annually: 199.99,
    features: {
      daily_review_cap: -1,
      simulacros_per_week: -1,
      analytics: true,
      export: true,
      mentorship: true,
      exclusive_content: true,
    },
    is_active: true,
  },
];

/** GET /billing/subscription — cae a plan Free de demo si el gateway no responde. */
export async function getSubscription(): Promise<SubscriptionResponse> {
  try {
    return await apiFetch('billing/subscription', subscriptionResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoSubscription();
    throw error;
  }
}

/** GET /billing/history — cae a historial de demo si el gateway no responde. */
export async function getBillingHistory(cursor?: string): Promise<BillingHistory> {
  try {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return await apiFetch(`billing/history${query}`, billingHistorySchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { data: demoPayments(), next_cursor: null };
    }
    throw error;
  }
}

/** POST /billing/subscribe — inicia checkout de Stripe. Sin fallback: requiere gateway real. */
export async function subscribe(input: SubscribeInput): Promise<SubscribeResponse> {
  return apiFetch('billing/subscribe', subscribeResponseSchema, { method: 'POST', body: input });
}

/** POST /billing/portal — URL del Customer Portal de Stripe. Sin fallback: requiere gateway real. */
export async function openBillingPortal(): Promise<PortalResponse> {
  return apiFetch('billing/portal', portalResponseSchema, { method: 'POST' });
}

/** POST /billing/scholarship/apply */
export async function applyForScholarship(
  input: ScholarshipApplyInput,
): Promise<ScholarshipApplyResponse> {
  try {
    return await apiFetch('billing/scholarship/apply', scholarshipApplyResponseSchema, {
      method: 'POST',
      body: input,
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { application_id: crypto.randomUUID(), status: 'pending' };
    }
    throw error;
  }
}
