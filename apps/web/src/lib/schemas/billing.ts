import { z } from 'zod';

/** Ciclo de facturación soportado por billing-svc. */
export const billingCycleSchema = z.enum(['monthly', 'annually']);
export type BillingCycle = z.infer<typeof billingCycleSchema>;

/** Códigos de tier del modelo freemium. */
export const tierCodeSchema = z.enum(['free', 'premium', 'pro']);
export type TierCode = z.infer<typeof tierCodeSchema>;

/** Features de un tier: mapa flexible (daily_review_cap, simulacros_per_week, analytics, ...). */
export const tierFeaturesSchema = z.record(z.string(), z.union([z.boolean(), z.number(), z.string()]));

export const tierSchema = z.object({
  code: tierCodeSchema,
  name: z.string().min(1),
  price_monthly: z.number().nonnegative(),
  price_annually: z.number().nonnegative(),
  features: tierFeaturesSchema,
  is_active: z.boolean().default(true),
});
export type Tier = z.infer<typeof tierSchema>;

export const subscriptionStatusSchema = z.enum([
  'active',
  'past_due',
  'cancelled',
  'expired',
  'trialing',
]);
export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;

export const subscriptionSchema = z.object({
  id: z.uuid(),
  user_id: z.uuid(),
  tier_code: tierCodeSchema,
  status: subscriptionStatusSchema,
  current_period_start: z.iso.datetime().nullable().optional(),
  current_period_end: z.iso.datetime().nullable().optional(),
  cancel_at_period_end: z.boolean().default(false),
  trial_end: z.iso.datetime().nullable().optional(),
});
export type Subscription = z.infer<typeof subscriptionSchema>;

/** Respuesta de GET /billing/subscription. */
export const subscriptionResponseSchema = z.object({
  subscription: subscriptionSchema,
  tier: tierSchema,
});
export type SubscriptionResponse = z.infer<typeof subscriptionResponseSchema>;

export const paymentStatusSchema = z.enum(['pending', 'succeeded', 'failed', 'refunded']);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

export const paymentSchema = z.object({
  id: z.uuid(),
  amount: z.number(),
  currency: z.string().default('EUR'),
  status: paymentStatusSchema,
  invoice_url: z.string().nullable().optional(),
  created_at: z.iso.datetime(),
});
export type Payment = z.infer<typeof paymentSchema>;

/** Respuesta de GET /billing/history. */
export const billingHistorySchema = z.object({
  data: z.array(paymentSchema),
  next_cursor: z.string().nullable(),
});
export type BillingHistory = z.infer<typeof billingHistorySchema>;

/** POST /billing/subscribe */
export const subscribeInputSchema = z.object({
  tier_code: z.enum(['premium', 'pro']),
  billing_cycle: billingCycleSchema,
  promo_code: z.string().min(1).optional(),
});
export type SubscribeInput = z.infer<typeof subscribeInputSchema>;

export const subscribeResponseSchema = z.object({
  checkout_url: z.string(),
});
export type SubscribeResponse = z.infer<typeof subscribeResponseSchema>;

/** POST /billing/portal */
export const portalResponseSchema = z.object({
  portal_url: z.string(),
});
export type PortalResponse = z.infer<typeof portalResponseSchema>;

/** POST /billing/scholarship/apply */
export const scholarshipApplyInputSchema = z.object({
  reason: z.string().min(20, { error: 'Cuéntanos tu situación con al menos 20 caracteres' }).max(1000),
});
export type ScholarshipApplyInput = z.infer<typeof scholarshipApplyInputSchema>;

export const scholarshipApplyResponseSchema = z.object({
  application_id: z.uuid(),
  status: z.literal('pending'),
});
export type ScholarshipApplyResponse = z.infer<typeof scholarshipApplyResponseSchema>;
