import { describe, it, expect } from "vitest";
import {
  checkoutOutcome,
  NO_PURCHASE_MESSAGE,
} from "../../src/lib/checkoutFeedback.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * Retorno vazio ou inválido do início do checkout NÃO é compra concluída. O
 * usuário precisa ver que nada foi confirmado, em vez de um "acesso ativo" que
 * não existe.
 *
 * ANTES: o teste procurava a string `result?.subscribed && result.plan ===
 * "lifetime"` dentro de `PlanosPage.tsx`. Passava mesmo que outro caminho do
 * componente anunciasse compra concluída.
 * AGORA: exercita a decisão que a página usa.
 */

describe("retorno do início do checkout", () => {
  it("segue para o pagamento quando o Stripe devolve URL", () => {
    const outcome = checkoutOutcome({ url: "https://checkout.stripe.com/x" });
    expect(outcome).toEqual({ kind: "redirect", url: "https://checkout.stripe.com/x" });
  });

  it("não anuncia compra em resposta vazia ou nula", () => {
    for (const empty of [null, undefined, {}]) {
      const outcome = checkoutOutcome(empty as never);
      expect(outcome.kind).toBe("failed");
      expect(outcome.kind === "failed" && outcome.message).toBe(NO_PURCHASE_MESSAGE);
    }
  });

  it("diz que nada foi confirmado quando a resposta não traz URL", () => {
    const outcome = checkoutOutcome({ subscribed: false, plan: "free" });
    expect(outcome.kind).toBe("failed");
    expect(outcome.kind === "failed" && outcome.message).toContain("Nenhuma compra foi confirmada");
  });

  it("só fala em acesso ativo para o vitalício já pago", () => {
    const outcome = checkoutOutcome({ subscribed: true, plan: "lifetime" });
    expect(outcome.kind).toBe("already-active");
  });

  it("não trata assinatura ativa como compra concluída neste fluxo", () => {
    for (const plan of ["premium", "professional", "annual", "free"]) {
      expect(checkoutOutcome({ subscribed: true, plan }).kind).toBe("failed");
    }
  });

  it("prefere a URL de pagamento a qualquer mensagem de status", () => {
    const outcome = checkoutOutcome({ url: "https://checkout.stripe.com/y", subscribed: true, plan: "lifetime" });
    expect(outcome.kind).toBe("redirect");
  });
});
