import { describe, it, expect } from "vitest";
import {
  isPushDelivered,
  shouldAdvanceCursor,
} from "../../supabase/functions/_shared/alert-delivery.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * `send-push` responde 200 mesmo sem entregar (usuário sem inscrição de push).
 * Se o `alerts-scan` contar isso como entrega, o cursor `last_concurso` avança e
 * o alerta daquele sorteio nunca mais é enviado — nem quando o usuário ativar o
 * push depois.
 */

describe("entrega de push", () => {
  it("não trata HTTP 200 com `sent: 0` como entregue", () => {
    // Caso exato do bug: 200, tabela de inscrições vazia.
    expect(isPushDelivered(true, { sent: 0 })).toBe(false);
  });

  it("trata `sent > 0` como entregue", () => {
    expect(isPushDelivered(true, { sent: 1 })).toBe(true);
    expect(isPushDelivered(true, { sent: 3 })).toBe(true);
  });

  it("não trata erro HTTP como entregue, mesmo que o corpo diga `sent > 0`", () => {
    expect(isPushDelivered(false, { sent: 5 })).toBe(false);
    expect(isPushDelivered(false, { sent: 0 })).toBe(false);
  });

  it("não trata corpo ausente ou malformado como entregue", () => {
    expect(isPushDelivered(true, null)).toBe(false);
    expect(isPushDelivered(true, {})).toBe(false);
    expect(isPushDelivered(true, { sent: "1" })).toBe(false);
    expect(isPushDelivered(true, { sent: null })).toBe(false);
  });
});

describe("cursor do alerta", () => {
  it("não avança quando qualquer entrega falhou", () => {
    expect(shouldAdvanceCursor([true, false])).toBe(false);
    expect(shouldAdvanceCursor([false])).toBe(false);
    expect(shouldAdvanceCursor([true, true, false])).toBe(false);
  });

  it("avança quando todas as entregas foram confirmadas", () => {
    expect(shouldAdvanceCursor([true, true])).toBe(true);
    expect(shouldAdvanceCursor([true])).toBe(true);
  });

  it("avança quando não havia alerta a entregar", () => {
    // Nada a entregar não é falha de entrega; preserva o comportamento anterior.
    expect(shouldAdvanceCursor([])).toBe(true);
  });
});
