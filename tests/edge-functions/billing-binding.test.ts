import { describe, it, expect } from "vitest";
import {
  customerIdFromProfile,
  needsCustomerCreation,
  isBindingConfirmed,
} from "../../supabase/functions/_shared/billing-customer.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * O cliente do Stripe é resolvido pelo `stripe_customer_id` do perfil
 * autenticado. Buscar por e-mail permitia herdar a assinatura de outra pessoa
 * apenas cadastrando o mesmo endereço.
 *
 * ANTES (`billing-binding`/`portal-binding`): o teste lia
 * `create-checkout`, `check-subscription` e `customer-portal` como texto e
 * procurava `.eq("id", auth.userId)`. Quebrava em qualquer reformatação e
 * passava se o vínculo fosse feito por outro caminho.
 * AGORA: exercita as decisões reais usadas pelas três funções.
 */

describe("resolução do cliente do Stripe", () => {
  it("usa o cliente já vinculado ao perfil", () => {
    expect(customerIdFromProfile({ stripe_customer_id: "cus_123" })).toBe("cus_123");
  });

  it("não resolve cliente a partir de e-mail", () => {
    // O perfil pode conter o e-mail; ele é irrelevante para o vínculo.
    const profile = { stripe_customer_id: null, email: "alguem@exemplo.com" };
    expect(customerIdFromProfile(profile)).toBeNull();
    expect(needsCustomerCreation(profile)).toBe(true);
  });

  it("trata perfil ausente, nulo e id vazio como não vinculado", () => {
    expect(customerIdFromProfile(null)).toBeNull();
    expect(customerIdFromProfile(undefined)).toBeNull();
    expect(customerIdFromProfile({})).toBeNull();
    expect(customerIdFromProfile({ stripe_customer_id: "" })).toBeNull();
    expect(customerIdFromProfile({ stripe_customer_id: "   " })).toBeNull();
  });

  it("só cria cliente novo quando não existe vínculo", () => {
    expect(needsCustomerCreation({ stripe_customer_id: "cus_123" })).toBe(false);
    expect(needsCustomerCreation(null)).toBe(true);
  });
});

describe("confirmação do vínculo recém-criado", () => {
  it("aceita o vínculo apenas quando o id gravado é o do cliente criado no Stripe", () => {
    expect(isBindingConfirmed("cus_123", "cus_123")).toBe(true);
  });

  it("rejeita quando o update condicional não afetou nenhuma linha", () => {
    // Caso real: o `.is("stripe_customer_id", null)` não casa porque outra
    // requisição concorrente já vinculou — sem esta checagem, o checkout
    // seguiria cobrando um cliente não vinculado ao perfil.
    expect(isBindingConfirmed(null, "cus_123")).toBe(false);
    expect(isBindingConfirmed(undefined, "cus_123")).toBe(false);
  });
});
