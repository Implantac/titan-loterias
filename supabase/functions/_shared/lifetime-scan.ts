import { isPaidOneTimeCheckout, lineItemsContainLifetime, isRevokedCharge } from "./plan-detection.ts";

/** Varredura de compra vitalícia válida: sessão paga, item vitalício e
 * cobrança NÃO reembolsada/disputada. Sem a última checagem, reembolso do
 * vitalício nunca revogava o acesso. */
// deno-lint-ignore no-explicit-any
export async function hasValidLifetimePurchase(stripe: any, customerId: string, lifetimePriceId: string): Promise<boolean> {
  const sessions = await stripe.checkout.sessions.list({ customer: customerId, limit: 100 });
  for (const session of sessions.data) {
    if (!isPaidOneTimeCheckout(session)) continue;
    const items = await stripe.checkout.sessions.listLineItems(session.id);
    if (!lineItemsContainLifetime(items.data, lifetimePriceId)) continue;
    const piId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (piId) {
      const pi = await stripe.paymentIntents.retrieve(piId, { expand: ["latest_charge"] });
      const charge = typeof pi.latest_charge === "object" ? pi.latest_charge : null;
      if (isRevokedCharge(charge)) continue;
    }
    return true;
  }
  return false;
}
