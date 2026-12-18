/**
 * Detecção do plano efetivo de um cliente no Stripe.
 *
 * ESTE MÓDULO NÃO LÊ `Deno.env` NEM IMPORTA `billing.ts` DE PROPÓSITO.
 * `billing.ts` resolve os IDs de produto no carregamento do módulo (para permitir
 * override por variável de ambiente), o que o torna inimportável fora do runtime
 * do Deno. Aqui o catálogo entra por parâmetro, então a regra de negócio — a
 * parte que já errou em produção — pode ser testada por comportamento.
 *
 * HISTÓRICO (bugs reais que estes testes passam a cobrir):
 * 1. Uma compra vitalícia era IGNORADA quando o cliente também tinha assinatura
 *    profissional ativa: a condição era
 *    `detected !== "professional" && detected !== "lifetime"`, então quem era
 *    profissional nunca tinha as sessões de pagamento único inspecionadas e
 *    perdia o vitalício já pago. A regra agora é: só pula a varredura quando o
 *    plano já é `lifetime`.
 * 2. Sessão de checkout não paga (ou de assinatura) não pode ser contada como
 *    compra vitalícia.
 */

export type DetectedPlan = "free" | "premium" | "professional" | "lifetime";

export interface BillingCatalog {
  /** `prod_*` → plano. */
  productToPlan: Record<string, DetectedPlan>;
  /** Peso de cada plano para escolher o maior entre as assinaturas. */
  planRank: Record<string, number>;
  /** `price_*` da compra vitalícia (pagamento único). */
  lifetimePriceId: string;
}

export interface SubscriptionLike {
  status?: string;
  current_period_end?: number;
  items?: { data?: Array<{ current_period_end?: number; price?: { product?: unknown } | null }> };
}

/** Basil moved the billing period to subscription items; retain legacy support. */
export function subscriptionEndIso(sub: SubscriptionLike | null): string | null {
  const timestamp = sub?.items?.data?.[0]?.current_period_end ?? sub?.current_period_end;
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return null;
  const date = new Date(timestamp * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export interface CheckoutSessionLike {
  payment_status?: string;
  mode?: string;
}

export interface LineItemLike {
  price?: { id?: string } | null;
}

/** Período de graça: past_due mantém acesso enquanto o Stripe tenta cobrar
 * (padrão de mercado); unpaid/canceled/incomplete não mantêm. Sem status
 * (fixtures legadas) conta como ativo. */
export const ENTITLED_SUBSCRIPTION_STATUSES = ["active", "trialing", "past_due"] as const;
export function isEntitledSubscription(sub: SubscriptionLike): boolean {
  return sub.status === undefined || (ENTITLED_SUBSCRIPTION_STATUSES as readonly string[]).includes(sub.status);
}

export interface ChargeLike {
  refunded?: boolean; disputed?: boolean;
  amount?: number; amount_refunded?: number;
}
/** Reembolso total ou disputa (chargeback) revoga o direito da compra. */
export function isRevokedCharge(charge: ChargeLike | null | undefined): boolean {
  if (!charge) return false;
  if (charge.disputed) return true;
  if (charge.refunded) return true;
  return typeof charge.amount === "number" && charge.amount > 0
    && typeof charge.amount_refunded === "number"
    && charge.amount_refunded >= charge.amount;
}

/** Plano de uma assinatura ativa, ou `null` se o produto não for conhecido. */
function planOfSubscription(sub: SubscriptionLike, catalog: BillingCatalog): DetectedPlan | null {
  const productId = sub.items?.data?.[0]?.price?.product;
  if (typeof productId !== "string") return null;
  return catalog.productToPlan[productId] ?? null;
}

/**
 * Maior plano entre as assinaturas ativas, junto da assinatura que o definiu.
 *
 * Empate fica com a PRIMEIRA assinatura, que é a que fornece
 * `current_period_end` para a interface.
 */
export function bestActiveSubscription<T extends SubscriptionLike>(
  subs: readonly T[],
  catalog: BillingCatalog,
): { plan: DetectedPlan; subscription: T | null } {
  let plan: DetectedPlan = "free";
  let subscription: T | null = null;

  for (const sub of subs) {
    if (!isEntitledSubscription(sub)) continue;
    const candidate = planOfSubscription(sub, catalog);
    if (!candidate) continue;
    if ((catalog.planRank[candidate] ?? 0) > (catalog.planRank[plan] ?? 0)) {
      plan = candidate;
      subscription = sub;
    }
  }

  return { plan, subscription };
}

export function planFromActiveSubscriptions(
  subs: readonly SubscriptionLike[],
  catalog: BillingCatalog,
): DetectedPlan {
  return bestActiveSubscription(subs, catalog).plan;
}

/**
 * Só uma sessão PAGA, de pagamento único, pode conter uma compra vitalícia.
 * Sessão de assinatura (`mode: "subscription"`) nunca conta.
 */
export function isPaidOneTimeCheckout(session: CheckoutSessionLike): boolean {
  return session.payment_status === "paid" && session.mode === "payment";
}

export function lineItemsContainLifetime(
  items: readonly LineItemLike[],
  lifetimePriceId: string,
): boolean {
  return items.some((item) => item.price?.id === lifetimePriceId);
}

/**
 * Plano final do cliente: assinatura ativa mais a compra vitalícia, se houver.
 *
 * `scanForLifetimePurchase` é injetado porque a varredura real pagina sessões e
 * line items na API do Stripe.
 */
export async function resolveCustomerPlan(
  subs: readonly SubscriptionLike[],
  options: {
    catalog: BillingCatalog;
    scanForLifetimePurchase: () => Promise<boolean>;
  },
): Promise<DetectedPlan> {
  const fromSubscriptions = planFromActiveSubscriptions(subs, options.catalog);

  // Já é vitalício pela assinatura: não há o que procurar.
  if (fromSubscriptions === "lifetime") return "lifetime";

  const lifetimePurchase = await options.scanForLifetimePurchase();
  return lifetimePurchase ? "lifetime" : fromSubscriptions;
}
