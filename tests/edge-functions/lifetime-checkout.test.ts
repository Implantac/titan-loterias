import { describe, it, expect, vi } from "vitest";
import {
  bestActiveSubscription,
  planFromActiveSubscriptions,
  isPaidOneTimeCheckout,
  lineItemsContainLifetime,
  resolveCustomerPlan,
  type BillingCatalog,
  type SubscriptionLike,
} from "../../supabase/functions/_shared/plan-detection.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * Quem pagou o plano vitalício não pode PERDER o plano por também ter (ou ter
 * tido) uma assinatura profissional ativa. A condição antiga —
 * `detected !== "professional" && detected !== "lifetime"` — pulava a varredura
 * das compras de pagamento único justamente para os profissionais, e o vitalício
 * pago sumia da conta.
 *
 * O catálogo entra por parâmetro; estes IDs são fixtures do teste, não os de
 * produção.
 */

const CATALOG: BillingCatalog = {
  productToPlan: {
    prod_premium: "premium",
    prod_pro: "professional",
    prod_lifetime: "lifetime",
  },
  planRank: { free: 0, premium: 1, professional: 2, lifetime: 3 },
  lifetimePriceId: "price_lifetime",
};

const PRO = "prod_pro";
const PREMIUM = "prod_premium";

function sub(product: string, periodEnd = 1_800_000_000): SubscriptionLike {
  return { current_period_end: periodEnd, items: { data: [{ price: { product } }] } };
}

describe("plano a partir das assinaturas ativas", () => {
  it("escolhe o plano de maior peso, sem depender da ordem", () => {
    expect(planFromActiveSubscriptions([sub(PREMIUM), sub(PRO)], CATALOG)).toBe("professional");
    expect(planFromActiveSubscriptions([sub(PRO), sub(PREMIUM)], CATALOG)).toBe("professional");
  });

  it("devolve free sem assinatura ou com produto desconhecido", () => {
    expect(planFromActiveSubscriptions([], CATALOG)).toBe("free");
    expect(planFromActiveSubscriptions([sub("prod_desconhecido")], CATALOG)).toBe("free");
  });

  it("informa a assinatura que definiu o plano (origem da data de renovação)", () => {
    const chosen = bestActiveSubscription([sub(PREMIUM, 111), sub(PRO, 222)], CATALOG);
    expect(chosen.plan).toBe("professional");
    expect(chosen.subscription?.current_period_end).toBe(222);
  });
});

describe("compra vitalícia", () => {
  it("só considera sessão paga de pagamento único", () => {
    expect(isPaidOneTimeCheckout({ payment_status: "paid", mode: "payment" })).toBe(true);
    expect(isPaidOneTimeCheckout({ payment_status: "unpaid", mode: "payment" })).toBe(false);
    expect(isPaidOneTimeCheckout({ payment_status: "no_payment_required", mode: "payment" })).toBe(false);
    // Assinatura nunca conta como compra vitalícia.
    expect(isPaidOneTimeCheckout({ payment_status: "paid", mode: "subscription" })).toBe(false);
  });

  it("reconhece o preço vitalício entre os itens da sessão", () => {
    expect(lineItemsContainLifetime([{ price: { id: "price_outro" } }], "price_lifetime")).toBe(false);
    expect(
      lineItemsContainLifetime(
        [{ price: { id: "price_outro" } }, { price: { id: "price_lifetime" } }],
        "price_lifetime",
      ),
    ).toBe(true);
    expect(lineItemsContainLifetime([{ price: null }], "price_lifetime")).toBe(false);
  });
});

describe("plano final do cliente", () => {
  it("mantém o vitalício mesmo com assinatura profissional ativa (regressão)", async () => {
    const scan = vi.fn(async () => true);
    const plan = await resolveCustomerPlan([sub(PRO)], {
      catalog: CATALOG,
      scanForLifetimePurchase: scan,
    });

    expect(plan).toBe("lifetime");
    // O ponto do bug: a varredura TEM de acontecer quando há assinatura pro.
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it("devolve o plano da assinatura quando não houve compra vitalícia", async () => {
    const plan = await resolveCustomerPlan([sub(PRO)], {
      catalog: CATALOG,
      scanForLifetimePurchase: async () => false,
    });
    expect(plan).toBe("professional");
  });

  it("devolve vitalício quando não há assinatura alguma", async () => {
    const plan = await resolveCustomerPlan([], {
      catalog: CATALOG,
      scanForLifetimePurchase: async () => true,
    });
    expect(plan).toBe("lifetime");
  });

  it("devolve free quando não há assinatura nem compra", async () => {
    const plan = await resolveCustomerPlan([], {
      catalog: CATALOG,
      scanForLifetimePurchase: async () => false,
    });
    expect(plan).toBe("free");
  });

  it("não consulta compras quando a própria assinatura já é vitalícia", async () => {
    const scan = vi.fn(async () => false);
    const plan = await resolveCustomerPlan([sub("prod_lifetime")], {
      catalog: CATALOG,
      scanForLifetimePurchase: scan,
    });
    expect(plan).toBe("lifetime");
    expect(scan).not.toHaveBeenCalled();
  });
});
