/** Métodos de pagamento por modo. Pix só em pagamento único (vitalício):
 * assinatura recorrente no Stripe exige cartão (Pix recorrente tem regras
 * próprias e não é suportado neste checkout). Módulo puro, testável. */
export function checkoutPaymentMethodTypes(mode: "subscription" | "payment"): string[] {
  return mode === "payment" ? ["card", "pix"] : ["card"];
}
