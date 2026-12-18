import { describe, expect, it } from "vitest";
import { scenarioCover } from "./ScenarioCover";
import { greedyCover } from "./GreedyOptimizer";
import { combinations } from "../core/combinatorics";

/** Prova exaustiva: todo cenário K tem jogo com >= M acertos. */
function worstCase(games: number[][], baseSize: number, k: number): number {
  let worst = Infinity;
  for (const drawn of combinations(baseSize, k)) {
    const d = new Set(drawn);
    let best = 0;
    for (const g of games) {
      const hits = g.filter(n => d.has(n)).length;
      if (hits > best) best = hits;
    }
    if (best < worst) worst = best;
  }
  return worst;
}

describe("scenarioCover (fechamento econômico cenários-K)", () => {
  it("Lotofácil base 18, garantia 14 se 15 na base: prova exaustiva e muito menos jogos que o tradicional", () => {
    const eco = scenarioCover(18, 15, 15, 14, { seed: 42 });
    expect(worstCase(eco.games, 18, 15)).toBeGreaterThanOrEqual(14);
    const trad = greedyCover(18, 15, 14);
    expect(eco.games.length).toBeLessThan(trad.games.length / 4);
  }, 30_000);

  it("Mega-Sena base 10, garantia 5 se 6 na base: prova exaustiva", () => {
    const eco = scenarioCover(10, 6, 6, 5, { seed: 42 });
    expect(worstCase(eco.games, 10, 6)).toBeGreaterThanOrEqual(5);
    const trad = greedyCover(10, 6, 5);
    expect(eco.games.length).toBeLessThan(trad.games.length);
  }, 30_000);

  it("Quina base 10, garantia 4 se 5 na base: prova exaustiva", () => {
    const eco = scenarioCover(10, 5, 5, 4, { seed: 42 });
    expect(worstCase(eco.games, 10, 5)).toBeGreaterThanOrEqual(4);
  }, 30_000);

  it("determinístico para a mesma seed", () => {
    const a = scenarioCover(12, 6, 6, 5, { seed: 7 });
    const b = scenarioCover(12, 6, 6, 5, { seed: 7 });
    expect(a.games).toEqual(b.games);
  }, 30_000);

  it("benchmark pinado: contagens econômicas conhecidas", () => {
    // Valores observados na implementação; se mudarem, atualizar com prova.
    expect(scenarioCover(18, 15, 15, 14, { seed: 42 }).games.length).toBe(24);
    expect(scenarioCover(10, 6, 6, 5, { seed: 42 }).games.length).toBe(14);
    expect(scenarioCover(10, 5, 5, 4, { seed: 42 }).games.length).toBe(14);
    expect(scenarioCover(12, 6, 6, 5, { seed: 42 }).games.length).toBeGreaterThan(0);
  }, 30_000);
});
