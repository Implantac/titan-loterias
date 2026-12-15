/**
 * Interpretação do retorno de `createCheckoutSession`.
 *
 * PROPRIEDADE PROTEGIDA
 * Uma resposta vazia, inválida ou que não seja o plano vitalício NÃO pode ser
 * apresentada ao cliente como compra concluída. O caminho antigo mostrava
 * "acesso ativo" em casos em que nada havia sido confirmado.
 *
 * A decisão mora aqui — e não dentro do componente — para poder ser testada por
 * comportamento, sem renderizar a página.
 */

export interface CheckoutSessionResult {
  /** `null` quando não há cobrança a abrir (já é vitalício ou é admin). */
  url?: string | null;
  subscribed?: boolean;
  plan?: string;
}

export const NO_PURCHASE_MESSAGE =
  "Não foi possível abrir o checkout. Nenhuma compra foi confirmada; tente novamente ou contate o suporte.";

export const ALREADY_ACTIVE_MESSAGE = "Seu acesso vitalício já está ativo.";

export type CheckoutOutcome =
  | { kind: "redirect"; url: string }
  | { kind: "already-active"; message: string }
  | { kind: "failed"; message: string };

export function checkoutOutcome(
  result: CheckoutSessionResult | null | undefined,
): CheckoutOutcome {
  // A URL de pagamento tem precedência: é o único caminho que leva à compra.
  if (result?.url) return { kind: "redirect", url: result.url };

  // Só o vitalício já pago justifica falar em acesso ativo: é pagamento único,
  // sem estado intermediário. Assinatura é verificada em outro fluxo.
  if (result?.subscribed && result.plan === "lifetime") {
    return { kind: "already-active", message: ALREADY_ACTIVE_MESSAGE };
  }

  return { kind: "failed", message: NO_PURCHASE_MESSAGE };
}
