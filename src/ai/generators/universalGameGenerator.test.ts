import { describe, expect, it } from "vitest";
import { generateGames } from "./universalGameGenerator";
import { scoreGame, applyScoreBonus } from "../engines/rankingEngine";
import { createXorshift32 } from "../core/rng";
import { computeFrequencyStats } from "@/engine/stats/statistics";
import { evaluateBetQuality } from "@/engine/stats/bet-quality";
import { LOTTERIES, type DrawResult } from "@/data/lotteries";
import { makeRng } from "@/engine/rng";
import type { IntentFilters } from "../core/aiTypes";

const filters: IntentFilters = {
  avoidSequences: false, balanceParity: false, balanceHighLow: false,
  prioritizeHot: false, prioritizeCold: false, frameCenter: false, limitRepetition: false,
};

function draws(count: number, total: number, pick: number, min = 1): DrawResult[] {
  const rng = makeRng(1234);
  return Array.from({ length: count }, (_, i) => {
    const pool = Array.from({ length: total }, (_, n) => n + min);
    const numbers: number[] = [];
    while (numbers.length < pick) numbers.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return { concurso: 3000 - i, date: "01/01/2026", numbers: numbers.sort((a, b) => a - b) };
  });
}

const sumBreakdown = (g: { scoreBreakdown: { points: number }[] }) =>
  g.scoreBreakdown.reduce((a, c) => a + c.points, 0);

describe("score × breakdown", () => {
  it("scoreGame: breakdown soma exatamente o total", () => {
    const d = draws(120, 25, 15);
    const stats = computeFrequencyStats(d, 25);
    const game = scoreGame([1, 2, 3, 5, 7, 9, 11, 13, 15, 17, 19, 20, 22, 24, 25], "lotofacil", stats, d);
    expect(sumBreakdown(game)).toBeCloseTo(game.totalScore, 9);
    expect(game.scoreBreakdown.length).toBeGreaterThanOrEqual(6);
  });

  it("applyScoreBonus registra delta aplicado após clamp", () => {
    const d = draws(60, 60, 6);
    const stats = computeFrequencyStats(d, 60);
    const game = scoreGame([1, 10, 20, 30, 40, 50], "megasena", stats, d);
    applyScoreBonus(game, "Teste", 500);
    expect(game.totalScore).toBe(100);
    expect(sumBreakdown(game)).toBeCloseTo(100, 9);
    applyScoreBonus(game, "Teste 2", -30);
    expect(game.totalScore).toBe(70);
    expect(sumBreakdown(game)).toBeCloseTo(70, 9);
  });

  it("generateGames: todo jogo tem breakdown somando o total, sem bônus Monte Carlo", () => {
    const d = draws(150, 25, 15);
    const stats = computeFrequencyStats(d, 25);
    const games = generateGames({
      lotteryId: "lotofacil", count: 5, riskProfile: "balanced", filters,
      stats, draws: d, rng: createXorshift32(99),
    });
    expect(games.length).toBe(5);
    for (const g of games) {
      expect(sumBreakdown(g)).toBeCloseTo(g.totalScore, 9);
      expect(g.scoreBreakdown.some((c) => /monte carlo/i.test(c.name))).toBe(false);
      expect(g.explanation.some((e) => /monte carlo/i.test(e))).toBe(false);
    }
    // sem duplicatas exatas após annealing
    expect(new Set(games.map((g) => g.numbers.join(","))).size).toBe(games.length);
  });

  it("annealing respeita customNumbers e excludeNumbers", () => {
    const d = draws(150, 60, 6);
    const stats = computeFrequencyStats(d, 60);
    const games = generateGames({
      lotteryId: "megasena", count: 5, riskProfile: "balanced",
      filters: { ...filters, customNumbers: [7, 42], excludeNumbers: [13] },
      stats, draws: d, rng: createXorshift32(7),
    });
    expect(games.length).toBeGreaterThan(0);
    for (const g of games) {
      expect(g.numbers).toContain(7);
      expect(g.numbers).toContain(42);
      expect(g.numbers).not.toContain(13);
      expect(sumBreakdown(g)).toBeCloseTo(g.totalScore, 9);
    }
  });

  it("bet-quality: scoreBreakdown em pontos soma o overall", () => {
    const d = draws(80, 25, 15);
    const stats = computeFrequencyStats(d, 25);
    const config = LOTTERIES.find((l) => l.id === "lotofacil")!;
    const report = evaluateBetQuality([1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 24, 25], stats, config, d);
    expect(report.scoreBreakdown).toBeDefined();
    expect(report.scoreBreakdown!.reduce((a, c) => a + c.points, 0)).toBeCloseTo(report.overall, 9);
  });
});

describe("generateGames — modalidades", () => {
  it("Super Sete: colunas 0–9 com repetição e score neutro explicado", () => {
    const d = draws(60, 10, 7, 0);
    const stats = computeFrequencyStats(d, 10);
    const games = generateGames({
      lotteryId: "supersete", count: 10, riskProfile: "balanced", filters,
      stats, draws: d, rng: createXorshift32(3),
    });
    expect(games).toHaveLength(10);
    for (const g of games) {
      expect(g.numbers).toHaveLength(7);
      g.numbers.forEach((n) => { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(9); });
      expect(sumBreakdown(g)).toBeCloseTo(g.totalScore, 9);
    }
  });

  it("Lotomania: retorna jogos 00–99 (antes retornava 0)", { timeout: 20000 }, () => {
    const d = draws(120, 100, 20, 0);
    const stats = computeFrequencyStats(d, 100);
    const games = generateGames({
      lotteryId: "lotomania", count: 5, riskProfile: "balanced", filters,
      stats, draws: d, rng: createXorshift32(11),
    });
    expect(games.length).toBe(5);
    for (const g of games) {
      expect(g.numbers).toHaveLength(50);
      expect(new Set(g.numbers).size).toBe(50);
      g.numbers.forEach((n) => { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(99); });
      expect(g.validation?.expectedHits).toBe(10);
      expect(sumBreakdown(g)).toBeCloseTo(g.totalScore, 9);
    }
  });

  it("+Milionária/Dia de Sorte/Timemania: extras anexados; Dupla Sena avisa parcial", () => {
    const cases = [
      ["maismilionaria", 50, 6, "trevos"],
      ["diadesorte", 31, 7, "mes_sorte"],
      ["timemania", 80, 7, "time_coracao"],
    ] as const;
    for (const [id, total, drawPick, key] of cases) {
      const d = draws(100, total, drawPick);
      const stats = computeFrequencyStats(d, total);
      const games = generateGames({
        lotteryId: id, count: 3, riskProfile: "balanced", filters,
        stats, draws: d, rng: createXorshift32(21),
      });
      expect(games.length, id).toBe(3);
      games.forEach((g) => expect(g.extras?.[0]?.key).toBe(key));
    }
    const d = draws(100, 50, 6);
    const games = generateGames({
      lotteryId: "duplasena", count: 3, riskProfile: "balanced", filters,
      stats: computeFrequencyStats(d, 50), draws: d, rng: createXorshift32(31),
    });
    expect(games.length).toBe(3);
    games.forEach((g) => expect(g.explanation.some((e) => /2 sorteios/.test(e))).toBe(true));
  });

  it("Federal: erro explícito", () => {
    expect(() => generateGames({
      lotteryId: "federal", count: 1, riskProfile: "balanced", filters, stats: [], draws: [],
    })).toThrow(/Federal/);
  });
});
