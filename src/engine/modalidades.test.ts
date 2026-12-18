import { describe, expect, it } from "vitest";
import { generateByStrategy } from "./strategies";
import { generateExtras, generateLotteryExtra, requiresExtra } from "./lottery-extras";
import { computeFrequencyStats } from "@/engine/stats/statistics";
import { LOTTERIES, type DrawResult } from "@/data/lotteries";
import {
  expectedHitsPerContest,
  expectedHitsPerDraw,
  getLotteryRules,
} from "@/ai/knowledge/lotteriesKnowledge";
import { runIntelligentPipeline } from "@/ai/knowledge/strategiesLibrary";
import { makeRng } from "./rng";

const cfg = (id: string) => LOTTERIES.find((l) => l.id === id)!;

function draws(count: number, total: number, pick: number, min = 1): DrawResult[] {
  const rng = makeRng(42);
  return Array.from({ length: count }, (_, i) => {
    const pool = Array.from({ length: total }, (_, n) => n + min);
    const numbers: number[] = [];
    while (numbers.length < pick) numbers.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return { concurso: 3000 - i, date: "01/01/2026", numbers: numbers.sort((a, b) => a - b) };
  });
}

describe("modalidades — regras honestas", () => {
  it("Super Sete: 7 colunas 0–9 com repetição, gera 0, não ordena", () => {
    const stats = computeFrequencyStats(draws(50, 10, 7, 0), 10);
    const games = Array.from({ length: 200 }, (_, i) =>
      generateByStrategy("hot", stats, cfg("supersete"), undefined, { seed: i + 1 }));
    for (const g of games) {
      expect(g).toHaveLength(7);
      g.forEach((n) => { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(9); });
    }
    expect(games.flat()).toContain(0);
    expect(games.some((g) => new Set(g).size < 7)).toBe(true); // repetição entre colunas
  });

  it("Lotomania: 50 dezenas distintas em 00–99, nunca 100", () => {
    const stats = computeFrequencyStats(draws(80, 100, 20, 0), 100);
    for (let seed = 1; seed <= 20; seed++) {
      const g = generateByStrategy("balanced", stats, cfg("lotomania"), undefined, { seed });
      expect(g).toHaveLength(50);
      expect(new Set(g).size).toBe(50);
      g.forEach((n) => { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(99); });
    }
  });

  it("Federal: erro explícito, sem fallback para Lotofácil", () => {
    expect(() => getLotteryRules("federal")).toThrow(/Federal/);
    expect(() => getLotteryRules("inexistente")).toThrow(/desconhecida/);
    expect(() => generateByStrategy("hot", [], cfg("federal"))).toThrow(/Federal/);
  });

  it("expectedHits usa sorteadas, não tamanho da aposta", () => {
    expect(expectedHitsPerDraw(getLotteryRules("timemania"))).toBeCloseTo((10 * 7) / 80);
    expect(expectedHitsPerDraw(getLotteryRules("lotomania"))).toBeCloseTo(10);
    expect(expectedHitsPerDraw(getLotteryRules("duplasena"))).toBeCloseTo((6 * 6) / 50);
    expect(expectedHitsPerContest(getLotteryRules("duplasena"))).toBeCloseTo(2 * (6 * 6) / 50);
  });

  it("extras obrigatórios: trevos, mês e time", () => {
    const rng = makeRng(7);
    const trevos = generateLotteryExtra("maismilionaria", undefined, rng)!;
    expect(trevos.key).toBe("trevos");
    const [a, b] = trevos.value.split("-").map(Number);
    expect(a).toBeGreaterThanOrEqual(1); expect(b).toBeLessThanOrEqual(6); expect(a).not.toBe(b);
    expect(generateExtras("diadesorte", rng)[0].key).toBe("mes_sorte");
    expect(generateExtras("timemania", rng)[0].key).toBe("time_coracao");
    expect(generateExtras("megasena", rng)).toEqual([]);
    expect(requiresExtra("maismilionaria")).toBe(true);
  });

  it("pipeline Lotomania retorna jogos válidos 00–99 (não 0 jogos)", () => {
    const d = draws(120, 100, 20, 0);
    const stats = computeFrequencyStats(d, 100);
    const result = runIntelligentPipeline(stats, d, "lotomania", "consensus", 10, { seed: 123 });
    expect(result.games).toHaveLength(10);
    for (const g of result.games) {
      expect(g).toHaveLength(50);
      expect(new Set(g).size).toBe(50);
      g.forEach((n) => { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(99); });
    }
  });

  it("pipeline +Milionária/Dia de Sorte/Timemania anexa extras; Super Sete/Federal recusam", () => {
    for (const [id, total, pick, key] of [
      ["maismilionaria", 50, 6, "trevos"],
      ["diadesorte", 31, 7, "mes_sorte"],
      ["timemania", 80, 7, "time_coracao"],
    ] as const) {
      const d = draws(80, total, pick);
      const stats = computeFrequencyStats(d, total);
      const result = runIntelligentPipeline(stats, d, id, "consensus", 3, { seed: 5 });
      expect(result.games).toHaveLength(3);
      expect(result.extras).toHaveLength(3);
      result.extras.forEach((e) => expect(e[0]?.key).toBe(key));
    }
    const d = draws(40, 10, 7, 0);
    expect(() => runIntelligentPipeline(computeFrequencyStats(d, 10), d, "supersete", "consensus", 3))
      .toThrow(/Super Sete/);
    expect(() => runIntelligentPipeline([], [], "federal", "consensus", 3)).toThrow(/Federal/);
  });
});
