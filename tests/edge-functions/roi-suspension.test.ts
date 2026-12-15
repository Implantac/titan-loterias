import { describe, it, expect } from "vitest";
import { aggregateBetResults } from "../../supabase/functions/_shared/bet-result-summary.ts";
import { useROIByLottery } from "../../src/hooks/useROIByLottery.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * Jogo salvo NÃO é comprovação de aposta paga nem de prêmio recebido. Por isso o
 * verificador de resultados não pode alimentar `user_roi_tracking`, e o hook de
 * ROI não pode devolver estimativas que sirvam para dimensionar banca com
 * dinheiro real.
 *
 * ANTES: o teste lia `notify-bet-results/index.ts` como texto e procurava a
 * string `roi_updated: 0`. Passava mesmo se o agrupamento passasse a calcular
 * gasto/prêmio presumido e a gravar em outro lugar.
 * AGORA: exercita o agrupamento real e verifica que ele só produz contagem de
 * acertos.
 */

const DRAW = [1, 2, 3, 4, 5, 6];

function bet(id: string, userId: string, numbers: number[], label?: string) {
  return { id, user_id: userId, numbers, label };
}

describe("agrupamento da conferência de jogos salvos", () => {
  it("conta apenas acertos, sem derivar gasto, prêmio ou ROI", () => {
    const { byUser } = aggregateBetResults(
      "megasena",
      [bet("b1", "u1", [1, 2, 3, 7, 8, 9])],
      DRAW,
      4,
    );
    const entry = byUser.get("u1")!;

    // O formato exato é a garantia: não existe campo monetário para preencher.
    expect(Object.keys(entry).sort()).toEqual(
      ["best", "bestLabel", "betIds", "games", "totalWinners"].sort(),
    );
    expect(entry.best).toBe(3);
  });

  it("não devolve nenhum campo de despesa ou prêmio", () => {
    const { byUser } = aggregateBetResults("megasena", [bet("b1", "u1", DRAW)], DRAW, 4);
    const entry = byUser.get("u1")! as unknown as Record<string, unknown>;
    for (const forbidden of ["spend", "prize", "premio", "valor", "roi", "cost", "expense"]) {
      expect(entry).not.toHaveProperty(forbidden);
    }
  });

  it("agrupa por usuário e escolhe o melhor jogo", () => {
    const { byUser } = aggregateBetResults(
      "megasena",
      [
        bet("b1", "u1", [1, 2, 3, 7, 8, 9], "jogo fraco"),
        bet("b2", "u1", [1, 2, 3, 5, 6, 9], "jogo forte"),
        bet("b3", "u2", [7, 8, 9, 10, 11, 12]),
      ],
      DRAW,
      4,
    );

    const u1 = byUser.get("u1")!;
    expect(u1.games).toBe(2);
    expect(u1.best).toBe(5);
    expect(u1.bestLabel).toBe("jogo forte");
    expect(u1.betIds).toEqual(["b1", "b2"]);
    expect(byUser.get("u2")!.best).toBe(0);
  });

  it("conta quantos jogos atingiram o mínimo de alerta", () => {
    const { byUser } = aggregateBetResults(
      "megasena",
      [
        bet("b1", "u1", [1, 2, 3, 4, 7, 8]),
        bet("b2", "u1", [1, 2, 3, 4, 5, 9]),
        bet("b3", "u1", [1, 2, 3, 7, 8, 9]),
      ],
      DRAW,
      4,
    );
    expect(byUser.get("u1")!.totalWinners).toBe(2);
  });

  it("ignora jogo malformado em vez de contá-lo como zero acerto", () => {
    const { validCount, byUser } = aggregateBetResults(
      "megasena",
      [bet("b1", "u1", [1, 2, 3, 4, 5, 6]), bet("b2", "u1", [1, 2])],
      DRAW,
      4,
    );
    expect(validCount).toBe(1);
    expect(byUser.get("u1")!.games).toBe(1);
  });

  it("reporta quantos jogos foram conferidos (regressão: `checked` era sempre 0)", () => {
    const { validCount } = aggregateBetResults(
      "megasena",
      [bet("b1", "u1", DRAW), bet("b2", "u2", DRAW), bet("b3", "u3", [9, 8])],
      DRAW,
      4,
    );
    expect(validCount).toBe(2);
  });
});

describe("hook de ROI", () => {
  it("não devolve estimativa de ROI a partir de jogos salvos", () => {
    const { data, loading } = useROIByLottery();
    expect(data).toEqual([]);
    expect(loading).toBe(false);
  });
});
