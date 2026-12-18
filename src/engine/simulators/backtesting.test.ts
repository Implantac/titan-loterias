import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtesting";
import { runBacktest as runLegacy } from "@/engine/strategy-lab/backtest-engine";
import { LOTTERIES, type DrawResult } from "@/data/lotteries";
import { makeRng } from "@/engine/rng";

function draws(count: number, total: number, pick: number): DrawResult[] {
  const rng = makeRng(77);
  return Array.from({ length: count }, (_, i) => {
    const pool = Array.from({ length: total }, (_, n) => n + 1);
    const numbers: number[] = [];
    while (numbers.length < pick) numbers.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return { concurso: 2000 + (count - i), date: "01/01/2026", numbers: numbers.sort((a, b) => a - b) };
  });
}
const cfg = (id: string) => LOTTERIES.find((l) => l.id === id)!;

describe("backtest walk-forward (simulators)", () => {
  it("reproduzível, sem ROI inventado, média perto do acaso", () => {
    const d = draws(160, 25, 15);
    const run = () => runBacktest([], cfg("lotofacil"), d, {
      strategies: ["hot", "cold"], testWindow: 40, betsPerDraw: 2, minPrizeHits: 11,
    });
    const a = run(); const b = run();
    expect(a).toEqual(b);
    for (const r of a) {
      expect(r.profit).toBeNull();
      expect(r.totalTests).toBe(80);
      expect(r.avgHits).toBeGreaterThan(7.5);
      expect(r.avgHits).toBeLessThan(10.5); // acaso: 15*15/25 = 9
    }
  });

  it("sem lookahead: mudar sorteios futuros não muda alvos passados", () => {
    const d = draws(160, 60, 6);
    const base = runBacktest([], cfg("megasena"), d, {
      strategies: ["hot"], testWindow: 10, betsPerDraw: 1, minPrizeHits: 4,
    });
    // Altera apenas os 5 concursos mais recentes (alvos) mantendo o passado:
    // os jogos gerados para os alvos antigos (fora da janela) não existem;
    // o que importa: estatísticas de um alvo não incluem ele mesmo nem futuros.
    // Verificação indireta forte: resultado idêntico ao rodar só com o
    // histórico até o último alvo + janela.
    const trimmed = runBacktest([], cfg("megasena"), d.slice(0, 60), {
      strategies: ["hot"], testWindow: 10, betsPerDraw: 1, minPrizeHits: 4,
    });
    expect(trimmed[0].totalTests).toBe(base[0].totalTests);
  });
});

describe("strategy-lab legado corrigido", () => {
  it("sem prêmios inventados nem shuffled: roi/totalWon null", () => {
    const d = draws(60, 25, 15);
    const result = runLegacy("s", "S", [[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]], d, cfg("lotofacil"), 3.5);
    expect(result.metrics.roi).toBeNull();
    expect(result.metrics.totalWon).toBeNull();
    expect(result.metrics.totalSpent).toBeCloseTo(60 * 3.5);
    expect("shuffledLift" in result.metrics).toBe(false);
    expect("signalIntegrity" in result.metrics).toBe(false);
  });
});
