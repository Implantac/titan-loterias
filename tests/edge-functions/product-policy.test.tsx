import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  SIGNUP_IP_POLICY,
  signupGateResponse,
  PRE_DRAW_ALERT_POLICY,
  preDrawAlertResponse,
} from "../../supabase/functions/_shared/product-policy.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * Dois recursos estão suspensos por decisão do proprietário, ambos já revertidos
 * sem querer no passado:
 *
 * 1. Limite de cadastro por IP — IP compartilhado não identifica pessoa.
 * 2. Aviso pré-sorteio (T-2h) — não existe horário oficial futuro verificável.
 *
 * ANTES: os testes procuravam as strings `allowed: true, suspended: true` e
 * `notified: 0` dentro dos arquivos das funções. Passavam se a política fosse
 * contornada por outro caminho de resposta.
 */

describe("cadastro por IP (suspenso)", () => {
  it("libera o cadastro sem reservar vaga por IP", () => {
    expect(signupGateResponse()).toEqual({ allowed: true, suspended: true });
  });

  it("continua suspenso", () => {
    expect(SIGNUP_IP_POLICY.suspended).toBe(true);
  });
});

describe("aviso pré-sorteio (suspenso)", () => {
  it("não notifica ninguém", () => {
    const response = preDrawAlertResponse();
    expect(response.notified).toBe(0);
    expect(response.suspended).toBe(true);
  });

  it("continua suspenso", () => {
    expect(PRE_DRAW_ALERT_POLICY.suspended).toBe(true);
  });
});

/**
 * A parte de interface é testada com render real: o card só precisa do hook de
 * push, que é substituído por um duplo de teste.
 */
vi.mock("@/hooks/usePushSubscription", () => ({
  usePushSubscription: () => ({
    supported: true,
    isSubscribed: true,
    loading: false,
    categories: [],
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
    updateCategories: vi.fn(),
    sendTest: vi.fn(),
  }),
}));

describe("interface do aviso pré-sorteio", () => {
  it("informa a suspensão e não oferece ativação de T-2h", async () => {
    const { PushNotificationsCard } = await import(
      "../../src/components/settings/PushNotificationsCard.tsx"
    );
    render(<PushNotificationsCard />);

    expect(screen.getByText(/Avisos T-2h suspensos/)).toBeTruthy();

    // Exatamente as quatro categorias que existem de fato — nenhuma delas é o
    // aviso antes do sorteio.
    expect(screen.getAllByRole("switch")).toHaveLength(4);
    for (const label of [
      "Novos sorteios oficiais",
      "Comparação de jogos salvos",
      "Fechamentos e otimizações",
      "Sistema e atualizações",
    ]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.queryByText(/Antes do sorteio/i)).toBeNull();
    expect(screen.queryByText(/T-2h.*ativar/i)).toBeNull();
    expect(screen.getByText(/não comprova aposta ou prêmio/)).toBeTruthy();
  });
});
