import { describe, it, expect } from "vitest";
import {
  planDestination,
  loginDestination,
  planSelectionTarget,
} from "../../src/lib/planIntent.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * Escolher um plano leva à página de planos, preservando a escolha; sem sessão,
 * leva ao login e volta para essa página. Nenhum caminho inicia cobrança
 * automática.
 *
 * ANTES: o teste procurava `` `/planos?interest=${planType}` `` dentro de
 * `PricingSection.tsx` e a ausência da string `createCheckoutSession`.
 * AGORA: exercita os destinos reais.
 */

describe("intenção de plano após login", () => {
  it("preserva a escolha do plano no caminho de planos", () => {
    expect(planDestination("annual")).toBe("/planos?interest=annual");
    expect(planDestination("lifetime")).toBe("/planos?interest=lifetime");
  });

  it("autenticado vai direto para a página de planos", () => {
    expect(planSelectionTarget("lifetime", true)).toEqual({
      kind: "navigate",
      to: "/planos?interest=lifetime",
    });
  });

  it("sem sessão manda para o login devolvendo a pessoa ao destino", () => {
    const to = planSelectionTarget("annual", false).to;
    expect(to.startsWith("/login?next=")).toBe(true);
    // O destino vai codificado: `?` e `=` não podem quebrar a query do login.
    expect(to).toBe(`/login?next=${encodeURIComponent("/planos?interest=annual")}`);
    expect(decodeURIComponent(to.slice("/login?next=".length))).toBe("/planos?interest=annual");
  });

  it("a escolha nunca resulta em início de cobrança", () => {
    for (const planType of ["annual", "lifetime"] as const) {
      for (const isAuthenticated of [true, false]) {
        // O único tipo de retorno possível é navegação.
        expect(planSelectionTarget(planType, isAuthenticated).kind).toBe("navigate");
      }
    }
  });

  it("mantém o login apontando para o destino informado", () => {
    expect(loginDestination("/planos?interest=lifetime")).toBe(
      `/login?next=${encodeURIComponent("/planos?interest=lifetime")}`,
    );
  });
});
