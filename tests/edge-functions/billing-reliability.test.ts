import { describe, it, expect } from "vitest";
import {
  eventDecision,
  shouldFailOnRecordError,
  persistOrThrow,
} from "../../supabase/functions/_shared/billing-guard.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * Faturamento não pode "confirmar" o que não gravou, nem reconhecer um evento
 * do Stripe sem trilha de auditoria. Como o Stripe reenvia eventos, responder
 * 200 sem registrar significa dinheiro processado às cegas — e sem chance de
 * reprocessar.
 *
 * ANTES: o teste procurava `if (lookupError) throw` e `status: 500` no texto do
 * `stripe-webhook`. Passava mesmo que o 200 fosse devolvido por outro caminho.
 */

describe("idempotência do webhook", () => {
  it("não reconhece o evento quando o registro de eventos está indisponível", () => {
    // Deve virar 500 para o Stripe tentar de novo.
    expect(eventDecision({ data: null, error: { message: "connection error" } }).kind)
      .toBe("ledger-unavailable");
    expect(eventDecision({ data: null, error: new Error("boom") }).kind)
      .toBe("ledger-unavailable");
  });

  it("descarta entrega repetida do mesmo evento", () => {
    expect(eventDecision({ data: { id: "evt_1" }, error: null }).kind).toBe("skip-duplicate");
  });

  it("processa evento novo, quando o ledger respondeu", () => {
    expect(eventDecision({ data: null, error: null }).kind).toBe("process");
  });

  it("não confunde ledger vazio com ledger quebrado", () => {
    expect(eventDecision({ data: null, error: null }).kind).not.toBe("ledger-unavailable");
  });
});

describe("registro do evento processado", () => {
  it("aceita violação de unicidade como entrega concorrente do mesmo evento", () => {
    expect(shouldFailOnRecordError({ code: "23505" })).toBe(false);
  });

  it("falha em qualquer outro erro de gravação", () => {
    expect(shouldFailOnRecordError({ code: "42501" })).toBe(true);
    expect(shouldFailOnRecordError({ code: "23514" })).toBe(true);
    expect(shouldFailOnRecordError({})).toBe(true);
  });

  it("não falha quando a gravação deu certo", () => {
    expect(shouldFailOnRecordError(null)).toBe(false);
    expect(shouldFailOnRecordError(undefined)).toBe(false);
  });
});

describe("confirmação de escrita", () => {
  it("lança quando a escrita falha", async () => {
    await expect(
      persistOrThrow(async () => ({ error: { message: "update failed" } }), "Could not persist"),
    ).rejects.toThrow("Could not persist");
  });

  it("não lança quando a escrita foi gravada", async () => {
    await expect(persistOrThrow(async () => ({ error: null }), "Could not persist")).resolves
      .toBeUndefined();
  });

  it("executa a escrita exatamente uma vez", async () => {
    let calls = 0;
    await persistOrThrow(async () => {
      calls += 1;
      return { error: null };
    }, "Could not persist");
    expect(calls).toBe(1);
  });
});
