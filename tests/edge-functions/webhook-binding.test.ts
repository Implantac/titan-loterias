import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  PROFILE_LOOKUP_COLUMN,
  profileLookupByCustomer,
  isUniqueBinding,
} from "../../supabase/functions/_shared/billing-customer.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * Um evento do Stripe só pode aplicar plano ao perfil JÁ vinculado àquele
 * customer id — nunca por e-mail. O e-mail no Stripe é mutável e controlado
 * pelo pagador; usá-lo como chave entregava plano pago à conta errada.
 */

describe("vínculo do webhook com o perfil", () => {
  it("resolve o perfil pela coluna do customer id", () => {
    expect(PROFILE_LOOKUP_COLUMN).toBe("stripe_customer_id");
    expect(profileLookupByCustomer("cus_123")).toEqual({
      column: "stripe_customer_id",
      value: "cus_123",
    });
  });

  it("não tem caminho de busca por e-mail", () => {
    // A garantia é estrutural: a chave só pode ser o customer id.
    expect(PROFILE_LOOKUP_COLUMN).not.toBe("email");
    expect(profileLookupByCustomer("cus_123").column).not.toContain("email");
  });

  it("exige exatamente um perfil afetado", () => {
    expect(isUniqueBinding(1)).toBe(true);
  });

  it("não aplica plano quando não há vínculo ou há vínculo duplicado", () => {
    // 0 = evento de um customer desconhecido → reconciliação manual.
    // 2 = mesmo customer em dois perfis → não pode escolher um em silêncio.
    expect(isUniqueBinding(0)).toBe(false);
    expect(isUniqueBinding(2)).toBe(false);
    expect(isUniqueBinding(null)).toBe(false);
    expect(isUniqueBinding(undefined)).toBe(false);
  });
});

/**
 * A parte abaixo é a única deste arquivo que continua lendo texto — e por um
 * motivo: é SQL de migration. Sem banco no ambiente de teste não há comportamento
 * a exercitar, então a assertiva sobre o arquivo é a verificação possível.
 */
describe("migration que protege o vínculo", () => {
  it("bloqueia escrita do vínculo por usuário autenticado", () => {
    const sql = readFileSync(
      resolve(process.cwd(), "supabase/migrations/20261113000001_protect_stripe_customer_binding.sql"),
      "utf8",
    );
    expect(sql).toContain("auth.role() = 'authenticated'");
    expect(sql).toContain("BEFORE INSERT OR UPDATE ON public.profiles");
  });
});
