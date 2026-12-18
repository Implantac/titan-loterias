/**
 * ScenarioCover — fechamento econômico por cenários-K.
 *
 * A garantia pedida é condicional: "se K dezenas sorteadas caírem na base,
 * pelo menos um jogo acerta M". O universo correto é o conjunto de cenários
 * (K-subconjuntos da base); um jogo cobre um cenário quando a interseção
 * tem >= M dezenas. Cobrir todos os M-subconjuntos (método tradicional) é
 * condição mais forte que a pedida e custa até ~16x mais jogos.
 *
 * Algoritmo: set cover guloso determinístico com desempate por seed,
 * múltiplas partidas (restarts) mantendo a menor solução, remoção de jogos
 * redundantes e melhoria local por troca 1-1. Reproduzível para a mesma seed.
 */

import { binomial, combinations, sampleCombinations } from "../core/combinatorics";
import { makeRng } from "../../rng";

const MAX_SCENARIOS = 60_000;
const MAX_CANDIDATES = 60_000;

export interface ScenarioCoverOptions {
  maxGames?: number;
  seed?: number;
  restarts?: number;
}

export interface ScenarioCoverOutput {
  games: number[][];
  scenarioCount: number;
  coveredScenarios: number;
  exhaustiveScenarios: boolean;
  exhaustiveCandidates: boolean;
  restarts: number;
}

export function scenarioCover(
  baseSize: number,
  pick: number,
  hitsInBase: number,
  minHits: number,
  opts: ScenarioCoverOptions = {},
): ScenarioCoverOutput {
  const empty: ScenarioCoverOutput = {
    games: [], scenarioCount: 0, coveredScenarios: 0,
    exhaustiveScenarios: true, exhaustiveCandidates: true, restarts: 0,
  };
  if (baseSize < pick || minHits > hitsInBase || hitsInBase > baseSize) return empty;

  const totalScenarios = binomial(baseSize, hitsInBase);
  const exhaustiveScenarios = totalScenarios <= MAX_SCENARIOS;
  const scenarios = exhaustiveScenarios
    ? combinations(baseSize, hitsInBase)
    : sampleCombinations(baseSize, hitsInBase, MAX_SCENARIOS, opts.seed);

  const totalCandidates = binomial(baseSize, pick);
  const exhaustiveCandidates = totalCandidates <= MAX_CANDIDATES;
  const candidates = exhaustiveCandidates
    ? combinations(baseSize, pick)
    : sampleCombinations(baseSize, pick, MAX_CANDIDATES, opts.seed);

  // Máscaras de bits da base (base <= 31 nos casos oferecidos; acima disso,
  // cai para conjuntos — aqui limitamos a 30 para segurança de 32 bits).
  const useMask = baseSize <= 30;
  const scenarioMasks = scenarios.map(s => s.reduce((acc, i) => acc | (1 << i), 0));
  const candidateMasks = candidates.map(c => c.reduce((acc, i) => acc | (1 << i), 0));
  const scenarioSets = useMask ? null : scenarios.map(s => new Set(s));

  // covers[c] = lista de cenários cobertos pelo candidato c.
  const covers: number[][] = candidates.map((cand, ci) => {
    const list: number[] = [];
    if (useMask) {
      const cm = candidateMasks[ci];
      for (let si = 0; si < scenarioMasks.length; si++) {
        let x = cm & scenarioMasks[si];
        let bits = 0;
        while (x) { x &= x - 1; bits++; if (bits >= minHits) break; }
        if (bits >= minHits) list.push(si);
      }
    } else {
      const cs = new Set(cand);
      for (let si = 0; si < scenarios.length; si++) {
        let hits = 0;
        for (const n of scenarioSets![si]) if (cs.has(n)) hits++;
        if (hits >= minHits) list.push(si);
      }
    }
    return list;
  });

  const maxGames = opts.maxGames ?? Number.MAX_SAFE_INTEGER;
  const seed = opts.seed ?? 42;
  // Restarts adaptativos: barato quando o problema é pequeno.
  const work = candidates.length * Math.max(1, scenarios.length);
  const restarts = opts.restarts ?? (work <= 500_000 ? 16 : work <= 5_000_000 ? 6 : 2);

  let best: number[] | null = null;
  let scenarioCandidatesCache: number[][] | null = null;

  for (let r = 0; r < restarts; r++) {
    const rng = makeRng(seed + r * 7919);
    // Ordem de desempate embaralhada deterministicamente por restart.
    const order = candidates.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const rank = new Array<number>(candidates.length);
    order.forEach((ci, pos) => { rank[ci] = pos; });

    const uncovered = new Uint8Array(scenarios.length).fill(1);
    let uncoveredCount = scenarios.length;
    const chosen: number[] = [];
    const used = new Uint8Array(candidates.length);
    // Ganho incremental: gains[ci] = cenários ainda descobertos que ci cobre.
    const gains = new Int32Array(candidates.length);
    for (let ci = 0; ci < candidates.length; ci++) gains[ci] = covers[ci].length;
    // scenarioCandidates[si] = candidatos que cobrem o cenário si.
    if (!scenarioCandidatesCache) {
      scenarioCandidatesCache = Array.from({ length: scenarios.length }, () => [] as number[]);
      covers.forEach((list, ci) => { for (const si of list) scenarioCandidatesCache![si].push(ci); });
    }
    const scenarioCandidates = scenarioCandidatesCache;

    while (uncoveredCount > 0 && chosen.length < maxGames) {
      let bestIdx = -1;
      let bestGain = 0;
      for (let ci = 0; ci < candidates.length; ci++) {
        if (used[ci]) continue;
        const gain = gains[ci];
        if (gain > bestGain || (gain === bestGain && gain > 0 && bestIdx >= 0 && rank[ci] < rank[bestIdx])) {
          bestGain = gain;
          bestIdx = ci;
        }
      }
      if (bestIdx < 0 || bestGain === 0) break;
      used[bestIdx] = 1;
      chosen.push(bestIdx);
      for (const si of covers[bestIdx]) {
        if (uncovered[si]) {
          uncovered[si] = 0;
          uncoveredCount--;
          for (const ci of scenarioCandidates[si]) gains[ci]--;
        }
      }
    }

    if (uncoveredCount > 0) {
      if (best === null) best = chosen;
      continue;
    }

    const pruned = pruneRedundant(chosen, covers, scenarios.length);
    // Troca local só quando o problema é pequeno o bastante para o navegador.
    const improved = work <= 5_000_000
      ? localSwap(pruned, covers, candidates.length, scenarios.length)
      : pruned;
    if (best === null || improved.length < best.length) best = improved;
    // Cota inferior simples: cenários / maior cobertura por jogo.
    const maxCover = Math.max(...covers.map(c => c.length), 1);
    if (best.length <= Math.ceil(scenarios.length / maxCover)) break;
  }

  const chosenIdx = best ?? [];
  const covered = new Uint8Array(scenarios.length);
  for (const ci of chosenIdx) for (const si of covers[ci]) covered[si] = 1;
  const coveredCount = covered.reduce((a, b) => a + b, 0);

  return {
    games: chosenIdx.map(ci => candidates[ci].slice().sort((a, b) => a - b)),
    scenarioCount: scenarios.length,
    coveredScenarios: coveredCount,
    exhaustiveScenarios,
    exhaustiveCandidates,
    restarts,
  };
}

/** Remove jogos cuja cobertura é subconjunto da união dos demais. */
function pruneRedundant(chosen: number[], covers: number[][], scenarioCount: number): number[] {
  const counts = new Int32Array(scenarioCount);
  for (const ci of chosen) for (const si of covers[ci]) counts[si]++;
  const result: number[] = [];
  // Tenta remover do último ao primeiro (guloso tende a sobrar no fim).
  const removed = new Set<number>();
  for (let i = chosen.length - 1; i >= 0; i--) {
    const ci = chosen[i];
    if (covers[ci].every(si => counts[si] >= 2)) {
      removed.add(ci);
      for (const si of covers[ci]) counts[si]--;
    }
  }
  for (const ci of chosen) if (!removed.has(ci)) result.push(ci);
  return result;
}

/** Troca 1-1: substitui um jogo por outro não usado se isso liberar remoção. */
function localSwap(
  chosen: number[],
  covers: number[][],
  candidateCount: number,
  scenarioCount: number,
): number[] {
  let current = chosen.slice();
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 4) {
    improved = false;
    const inSet = new Set(current);
    outer: for (let i = 0; i < current.length; i++) {
      const without = current.filter((_, j) => j !== i);
      const counts = new Int32Array(scenarioCount);
      for (const ci of without) for (const si of covers[ci]) counts[si]++;
      const missing: number[] = [];
      for (let si = 0; si < scenarioCount; si++) if (counts[si] === 0) missing.push(si);
      if (missing.length === 0) { current = without; improved = true; break; }
      // Procura candidato que cubra todos os cenários faltantes e ainda
      // permita podar outro jogo.
      for (let ci = 0; ci < candidateCount; ci++) {
        if (inSet.has(ci)) continue;
        const set = new Set(covers[ci]);
        if (!missing.every(si => set.has(si))) continue;
        const trial = pruneRedundant([...without, ci], covers, scenarioCount);
        if (trial.length < current.length) {
          current = trial;
          improved = true;
          break outer;
        }
      }
    }
  }
  return current;
}
