import { describe, it, expect } from "vitest";
import { isEntitledSubscription, isRevokedCharge, planFromActiveSubscriptions } from "../../supabase/functions/_shared/plan-detection.ts";
import { checkoutPaymentMethodTypes } from "../../supabase/functions/_shared/checkout-methods.ts";
import { hasValidLifetimePurchase } from "../../supabase/functions/_shared/lifetime-scan.ts";

const catalog = { productToPlan: { prod_p: "premium" as const }, planRank: { free: 0, premium: 1 }, lifetimePriceId: "price_life" };
const sub = (status: string) => ({ status, items: { data: [{ price: { product: "prod_p" } }] } });

describe("período de graça past_due", () => {
  it("past_due/trialing/active mantêm; unpaid/canceled não", () => {
    expect(isEntitledSubscription(sub("past_due"))).toBe(true);
    expect(planFromActiveSubscriptions([sub("past_due")], catalog)).toBe("premium");
    expect(planFromActiveSubscriptions([sub("unpaid")], catalog)).toBe("free");
    expect(planFromActiveSubscriptions([sub("canceled")], catalog)).toBe("free");
  });
});

describe("reembolso/disputa revoga", () => {
  it("total, refunded e disputed revogam; parcial não", () => {
    expect(isRevokedCharge({ amount: 9990, amount_refunded: 9990 })).toBe(true);
    expect(isRevokedCharge({ refunded: true })).toBe(true);
    expect(isRevokedCharge({ disputed: true })).toBe(true);
    expect(isRevokedCharge({ amount: 9990, amount_refunded: 1000 })).toBe(false);
    expect(isRevokedCharge(null)).toBe(false);
  });
  it("varredura não re-libera vitalício reembolsado", async () => {
    const stripe = {
      checkout: { sessions: {
        list: async () => ({ data: [{ id: "cs_1", payment_status: "paid", mode: "payment", payment_intent: "pi_1" }] }),
        listLineItems: async () => ({ data: [{ price: { id: "price_life" } }] }),
      } },
      paymentIntents: { retrieve: async () => ({ latest_charge: { refunded: true, amount: 9990, amount_refunded: 9990 } }) },
    };
    expect(await hasValidLifetimePurchase(stripe, "cus_1", "price_life")).toBe(false);
    stripe.paymentIntents.retrieve = async () => ({ latest_charge: { refunded: false, amount: 9990, amount_refunded: 0 } });
    expect(await hasValidLifetimePurchase(stripe, "cus_1", "price_life")).toBe(true);
  });
});

describe("Pix no checkout", () => {
  it("vitalício aceita pix; assinatura só cartão", () => {
    expect(checkoutPaymentMethodTypes("payment")).toEqual(["card", "pix"]);
    expect(checkoutPaymentMethodTypes("subscription")).toEqual(["card"]);
  });
});
