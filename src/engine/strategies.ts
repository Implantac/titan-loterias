import { NumberStats, generateSmartBet } from "@/engine/stats/statistics";
import { makeRng, shuffleWith, deriveSeed, freshSeed } from './rng';
import { LotteryConfig } from "@/data/lotteries";
import { getConsensusRanking, runAllModels } from "@/engine/ai/ml-models";

export type Strategy =
  | "smart"
  | "hot"
  | "cold"
  | "balanced"
  | "ml"
  | "fibonacci"
  | "primes"
  | "golden"
  | "pattern"
  | "lowDelay"
  | "sectors"
  | "trend"
  | "cycle"
  | "titan_pro"
  // Nomes reais dos 6 modelos estatísticos e heurísticos
  | "frequencyTrend"
  | "multiFactor"
  | "temporalPattern"
  | "bayesianScore"
  | "transitionScore"
  | "multiDimensionalPattern"
  // Aliases legados (nomes de marketing que foram corrigidos para honestidade)
  | "bayesian"
  | "markov_model"
  | "quantum"
  | "lstm"
  | "xgboost"
  | "randomForest"
  | "repetition"
  | "coreRepetition"
  | "coreSectors"
  | "markov"
  | "poisson"
  | "cluster"
  | "expert"
  | "hybrid";



export interface StrategyInfo {
  id: Strategy;
  label: string;
  desc: string;
  category: "basic" | "math" | "ai";
}

export const STRATEGIES: StrategyInfo[] = [
  // Basic
  { id: "smart", label: "Ponderada", desc: "Ponderação por frequência, tendência e ciclo do histórico", category: "basic" },
  { id: "hot", label: "Quentes", desc: "Dezenas com alta frequência recente e momentum positivo", category: "basic" },
  { id: "cold", label: "Frias", desc: "Dezenas com maior atraso no histórico (atraso não as torna mais prováveis)", category: "basic" },
  { id: "balanced", label: "Equilibrada", desc: "Mix proporcional com equilíbrio par/ímpar e alto/baixo", category: "basic" },
  { id: "trend", label: "Tendência", desc: "Números com momentum ascendente nas últimas rodadas", category: "basic" },
  // Math
  { id: "fibonacci", label: "Fibonacci", desc: "Dezenas baseadas na sequência de Fibonacci + estatística", category: "math" },
  { id: "primes", label: "Primos", desc: "Números primos ponderados por tendência e ciclo", category: "math" },
  { id: "golden", label: "Razão Áurea", desc: "Distribuição otimizada por φ (1.618)", category: "math" },
  { id: "sectors", label: "Setores", desc: "Cobertura equilibrada por faixas com melhor de cada setor", category: "math" },
  { id: "lowDelay", label: "Baixo Atraso", desc: "Números com maior atraso em relação ao intervalo médio observado", category: "math" },
  { id: "pattern", label: "Padrão", desc: "Padrões par/ímpar, alto/baixo e consecutividade", category: "math" },
  { id: "cycle", label: "Ciclo", desc: "Seleção baseada no desvio padrão e regularidade de gaps", category: "math" },
  // Heurísticas estatísticas (ids legados quantum/lstm/xgboost/randomForest mantidos por compatibilidade; os rótulos dizem o que são)
  { id: "quantum", label: "Padrões Multi-Dimensionais", desc: "Heurística de padrões multi-dimensionais sobre o histórico (sem computação quântica)", category: "ai" },
  { id: "randomForest", label: "Frequência e Tendência", desc: "Heurística ponderada de frequência e tendência histórica (sem árvores de decisão)", category: "ai" },
  { id: "xgboost", label: "Multi-Fatorial Estatístico", desc: "Pontuação estatística multi-fatorial com desvio padrão e ciclos (sem gradient boosting)", category: "ai" },
  { id: "lstm", label: "Padrões Temporais", desc: "Heurística de recência e intervalos entre aparições (sem rede neural)", category: "ai" },
  { id: "bayesian", label: "Pontuação Bayesiana", desc: "Heurística com priors históricos atualizados (descreve o passado, não prevê sorteio)", category: "ai" },
  { id: "markov_model", label: "Transição de Estados", desc: "Frequência histórica de transições entre concursos (heurística descritiva)", category: "ai" },
  // Modelos Estatísticos e Heurísticos (nomes analíticos complementares)
  { id: "frequencyTrend", label: "Frequência & Tendência", desc: "Heurística de frequência histórica ponderada, tendência e momentum", category: "math" },
  { id: "multiFactor", label: "Multi-Fatorial", desc: "Algoritmo estatístico multi-fatorial com desvio padrão e análise de gaps", category: "math" },
  { id: "temporalPattern", label: "Padrões Temporais", desc: "Heurística de séries temporais e recência de dezenas", category: "math" },
  { id: "bayesianScore", label: "Inferência Bayesiana (Score)", desc: "Heurística de atualização Bayesiana de priors históricos", category: "math" },
  { id: "transitionScore", label: "Transição de Estados", desc: "Matriz de transição estatística de ocorrência consecutiva", category: "math" },
  { id: "multiDimensionalPattern", label: "Padrões Multi-Dimensionais", desc: "Detecção de padrões estatísticos por ressonância e dispersão", category: "math" },
  // AI / Ensemble
  { id: "ml", label: "Ensemble Estatístico", desc: "Consenso ponderado dos 6 modelos estatísticos e heurísticos", category: "ai" },
  { id: "hybrid", label: "Estratégia Híbrida", desc: "Combina consenso dos modelos + análise de tendência + ciclos", category: "ai" },
  { id: "titan_pro", label: "Busca Heurística", desc: "Busca por jogos com maior aderência aos critérios estruturais escolhidos", category: "ai" },
];

function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) {
    if (n % i === 0) return false;
  }
  return true;
}

function getFibonacciNumbers(max: number): number[] {
  const fibs: number[] = [];
  let a = 1, b = 1;
  while (a <= max) {
    fibs.push(a);
    [a, b] = [b, a + b];
  }
  return fibs;
}

function weightedShuffle<T extends { weight: number }>(items: T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const totalWeight = result.slice(0, i + 1).reduce((s, x) => s + x.weight, 0);
    let r = rng() * totalWeight;
    for (let j = 0; j <= i; j++) {
      r -= result[j].weight;
      if (r <= 0) {
        [result[i], result[j]] = [result[j], result[i]];
        break;
      }
    }
  }
  return result;
}

function ensureBalancedSelection(selected: number[], pick: number, maxNum: number): number[] {
  // Ensure parity balance: no more than 60% of one type
  const evens = selected.filter(n => n % 2 === 0).length;
  const maxSameType = Math.ceil(pick * 0.6);

  if (evens > maxSameType || (selected.length - evens) > maxSameType) {
    // Rebalance by swapping excess
    const mid = Math.ceil(maxNum / 2);
    const balanced = [...selected].sort((a, b) => {
      const scoreA = (a % 2 === 0 ? 1 : 0) + (a > mid ? 1 : 0);
      const scoreB = (b % 2 === 0 ? 1 : 0) + (b > mid ? 1 : 0);
      return scoreA - scoreB; // diversify
    });
    return balanced.slice(0, pick).sort((a, b) => a - b);
  }
  return [...selected].sort((a, b) => a - b);
}

export function generateByStrategy(
  strategy: Strategy,
  stats: NumberStats[],
  config: LotteryConfig,
  filters?: any,
  options?: { seed?: number }
): number[] {
  if (config.id === "federal") {
    throw new Error("Federal não é suportada por este gerador: é bilhete numerado, sem volante de dezenas.");
  }
  if (config.id === "supersete") {
    // 7 colunas independentes 0–9, com repetição entre colunas e incluindo
    // o 0. Não é um pool de dezenas distintas e NÃO é ordenado: a posição
    // é a coluna. Estratégias de pool não se aplicam.
    const rng = makeRng(options?.seed ?? freshSeed());
    return Array.from({ length: 7 }, () => Math.floor(rng() * 10));
  }
  if (config.id === "lotomania") {
    // Volante 00–99: stats legados enumeram 1..100 (100 ≡ 00). Normaliza a
    // entrada e a saída para nunca gerar 100 nem excluir o 0.
    const normalized = stats.map((s) => (s.number === 100 ? { ...s, number: 0 } : s));
    const game = generateByStrategyInner(strategy, normalized, config, filters, options);
    return [...new Set(game.map((n) => (n === 100 ? 0 : n)))].sort((a, b) => a - b);
  }
  return generateByStrategyInner(strategy, stats, config, filters, options);
}

function generateByStrategyInner(
  strategy: Strategy,
  stats: NumberStats[],
  config: LotteryConfig,
  filters?: any, // Add optional filters support
  /** Sem seed cai em rng() (comportamento antigo); com seed o jogo é reproduzível. */
  options?: { seed?: number }
): number[] {
  const pick = config.pick;
  // Sem seed: seed única por chamada (contador), nunca Date.now() em ms —
  // chamadas em rajada no mesmo milissegundo duplicavam o jogo.
  const rng = makeRng(options?.seed ?? freshSeed());

  switch (strategy) {
    case "hot": {
      const pool = [...stats]
        .filter(s => s.status === "hot" || (s.status === "normal" && s.trend > 0))
        .map(s => ({ ...s, weight: Math.max(0.1, s.recentFreq * 2 + s.trend * 0.5 + s.momentum * 0.2 + rng() * 3) }));
      const shuffled = weightedShuffle(pool, rng);
      const selected = shuffled.slice(0, pick).map(s => s.number);
      while (selected.length < pick) {
        const n = Math.floor(rng() * config.numbers) + 1;
        if (!selected.includes(n)) selected.push(n);
      }
      return ensureBalancedSelection(selected, pick, config.numbers);
    }

    case "cold": {
      const pool = [...stats]
        .filter(s => s.status === "cold" || s.cycleScore > 1.2)
        .map(s => ({ ...s, weight: Math.max(0.1, s.cycleScore * 3 + s.lastSeen * 0.1 + rng() * 3) }));
      const shuffled = weightedShuffle(pool, rng);
      const selected = shuffled.slice(0, pick).map(s => s.number);
      while (selected.length < pick) {
        const n = Math.floor(rng() * config.numbers) + 1;
        if (!selected.includes(n)) selected.push(n);
      }
      return ensureBalancedSelection(selected, pick, config.numbers);
    }

    case "balanced": {
      const hot = stats.filter(s => s.status === "hot");
      const cold = stats.filter(s => s.status === "cold" && s.cycleScore > 1);
      const normal = stats.filter(s => s.status === "normal");
      const hotPick = Math.floor(pick * 0.35);
      const coldPick = Math.floor(pick * 0.25);
      const normalPick = pick - hotPick - coldPick;
      const sortByScore = (arr: NumberStats[]) =>
        shuffleWith(arr, rng).sort((a, b) =>
          (b.trend + b.cycleScore * 2) - (a.trend + a.cycleScore * 2));
      const selected = [
        ...sortByScore(hot).slice(0, hotPick),
        ...sortByScore(cold).slice(0, coldPick),
        ...sortByScore(normal).slice(0, normalPick),
      ].map(s => s.number);
      while (selected.length < pick) {
        const n = Math.floor(rng() * config.numbers) + 1;
        if (!selected.includes(n)) selected.push(n);
      }
      return ensureBalancedSelection(selected, pick, config.numbers);
    }

    case "trend": {
      const weighted = stats.map(s => ({
        ...s,
        weight: Math.max(0.1,
          (s.trend > 0 ? s.trend * 3 : 0.5) +
          (s.momentum > 0 ? s.momentum * 2 : 0) +
          s.recentFreq * 1.5
        ),
      }));
      const shuffled = weightedShuffle(weighted, rng);
      const selected = shuffled.slice(0, pick).map(s => s.number);
      return ensureBalancedSelection(selected, pick, config.numbers);
    }

    case "fibonacci": {
      const fibs = getFibonacciNumbers(config.numbers);
      const weighted = stats.map(s => ({
        ...s,
        weight: (fibs.includes(s.number) ? 5 : 1) + s.recentFreq * 0.3 + s.trend * 0.4 + (s.cycleScore > 1 ? 2 : 0),
      }));
      const shuffled = weightedShuffle(weighted, rng);
      return shuffled.slice(0, pick).map(s => s.number).sort((a, b) => a - b);
    }

    case "primes": {
      const primes = Array.from({ length: config.numbers }, (_, i) => i + 1).filter(isPrime);
      const weighted = stats.map(s => ({
        ...s,
        weight: (primes.includes(s.number) ? 4 : 1) +
          (s.status === "hot" ? 2 : 0) +
          s.trend * 0.5 +
          (s.cycleScore > 1.2 ? 3 : 0),
      }));
      const shuffled = weightedShuffle(weighted, rng);
      return shuffled.slice(0, pick).map(s => s.number).sort((a, b) => a - b);
    }

    case "golden": {
      const PHI = 1.618033988749895;
      const goldenPositions = Array.from({ length: pick * 3 }, (_, i) => {
        const pos = Math.round(((i * PHI) % 1) * config.numbers) + 1;
        return Math.min(pos, config.numbers);
      });
      const weighted = stats.map(s => ({
        ...s,
        weight: (goldenPositions.includes(s.number) ? 4 : 1) +
          s.recentFreq * 0.3 + s.trend * 0.3 + (s.cycleScore > 1 ? 2 : 0),
      }));
      const shuffled = weightedShuffle(weighted, rng);
      return shuffled.slice(0, pick).map(s => s.number).sort((a, b) => a - b);
    }

    case "sectors": {
      const sectorCount = Math.min(pick, 5);
      const sectorSize = Math.ceil(config.numbers / sectorCount);
      const selected: number[] = [];

      for (let sec = 0; sec < sectorCount; sec++) {
        const start = sec * sectorSize + 1;
        const end = Math.min((sec + 1) * sectorSize, config.numbers);
        const sectorStats = stats.filter(s => s.number >= start && s.number <= end);
        const perSector = Math.ceil(pick / sectorCount);

        const sorted = [...sectorStats].sort((a, b) => {
          const scoreA = a.recentFreq * 2 + a.trend * 1.5 + (a.cycleScore > 1 ? 5 : 0) + rng() * 2;
          const scoreB = b.recentFreq * 2 + b.trend * 1.5 + (b.cycleScore > 1 ? 5 : 0) + rng() * 2;
          return scoreB - scoreA;
        });

        sorted.slice(0, perSector).forEach(s => {
          if (selected.length < pick && !selected.includes(s.number)) {
            selected.push(s.number);
          }
        });
      }

      while (selected.length < pick) {
        const n = Math.floor(rng() * config.numbers) + 1;
        if (!selected.includes(n)) selected.push(n);
      }
      return selected.sort((a, b) => a - b);
    }

    case "lowDelay": {
      const sorted = [...stats].sort((a, b) => {
        const cycleA = a.cycleScore + (a.stdDev < a.avgGap ? 1 : 0);
        const cycleB = b.cycleScore + (b.stdDev < b.avgGap ? 1 : 0);
        return cycleB - cycleA;
      });
      const pool = sorted.slice(0, pick * 2);
      const weighted = pool.map(s => ({
        ...s,
        weight: s.cycleScore * 3 + (s.trend > 0 ? s.trend : 0) + rng() * 2,
      }));
      const shuffled = weightedShuffle(weighted, rng);
      return shuffled.slice(0, pick).map(s => s.number).sort((a, b) => a - b);
    }

    case "pattern": {
      const mid = Math.ceil(config.numbers / 2);
      const evens = stats.filter(s => s.number % 2 === 0)
        .map(s => ({ ...s, weight: Math.max(0.1, s.recentFreq + s.trend + rng() * 3) }));
      const odds = stats.filter(s => s.number % 2 !== 0)
        .map(s => ({ ...s, weight: Math.max(0.1, s.recentFreq + s.trend + rng() * 3) }));

      const evenPick = Math.ceil(pick / 2);
      const oddPick = pick - evenPick;
      const lowPick = Math.ceil(pick / 2);

      const shuffledEvens = weightedShuffle(evens, rng);
      const shuffledOdds = weightedShuffle(odds, rng);

      const candidates = new Set<number>();
      shuffledEvens.slice(0, evenPick * 2).forEach(s => candidates.add(s.number));
      shuffledOdds.slice(0, oddPick * 2).forEach(s => candidates.add(s.number));

      const selected: number[] = [];
      let lowCount = 0;
      const candidateArr = shuffleWith([...candidates], rng);

      for (const n of candidateArr) {
        if (selected.length >= pick) break;
        const isLow = n <= mid;
        if (isLow && lowCount >= lowPick) continue;
        if (!isLow && selected.length - lowCount >= pick - lowPick) continue;
        selected.push(n);
        if (isLow) lowCount++;
      }

      while (selected.length < pick) {
        const n = Math.floor(rng() * config.numbers) + 1;
        if (!selected.includes(n)) selected.push(n);
      }
      return selected.sort((a, b) => a - b);
    }

    case "cycle": {
      // Numbers whose gaps are most regular (low stdDev relative to avgGap) and are overdue
      const weighted = stats.map(s => ({
        ...s,
        weight: Math.max(0.1,
          (s.stdDev < s.avgGap * 0.5 ? 5 : s.stdDev < s.avgGap ? 3 : 1) +
          (s.cycleScore > 1.5 ? s.cycleScore * 4 : s.cycleScore * 2) +
          (s.trend > 0 ? s.trend : 0)
        ),
      }));
      const shuffled = weightedShuffle(weighted, rng);
      return shuffled.slice(0, pick).map(s => s.number).sort((a, b) => a - b);
    }

    case "ml": {
      const models = runAllModels(stats, config);
      const consensus = getConsensusRanking(models);
      const topPool = consensus.slice(0, Math.min(pick * 2, consensus.length));
      const shuffled = shuffleWith(topPool, rng);
      return shuffled.slice(0, pick).map(p => p.number).sort((a, b) => a - b);
    }

    case "hybrid": {
      // Combine ML consensus with trend and cycle analysis
      const models = runAllModels(stats, config);
      const consensus = getConsensusRanking(models);
      const consensusMap = new Map(consensus.map(c => [c.number, c.score]));

      const weighted = stats.map(s => ({
        ...s,
        weight: Math.max(0.1,
          ((consensusMap.get(s.number) as number) || 0) * 0.4 +
          (s.trend > 0 ? s.trend * 3 : 0) +
          s.cycleScore * 5 +
          (s.momentum > 0 ? s.momentum * 1.5 : 0) +
          (s.stdDev < s.avgGap * 0.5 ? 4 : 0) +
          s.recentFreq * 1.2
        ),
      }));
      const shuffled = weightedShuffle(weighted, rng);
      const selected = shuffled.slice(0, pick).map(s => s.number);
      return ensureBalancedSelection(selected, pick, config.numbers);
    }

    case "titan_pro": {
      // High-performance heuristics: top consensus + cycle urgency + trend momentum
      const models = runAllModels(stats, config);
      const consensus = getConsensusRanking(models);
      const consensusMap = new Map(consensus.map(c => [c.number, c.score]));
      
      const weighted = stats.map(s => {
        const cScore = (consensusMap.get(s.number) as number) || 0;
        const cycleUrgency = s.cycleScore > 1.4 ? 40 : s.cycleScore > 1 ? 15 : 0;
        const trendBonus = s.trend > 5 ? 20 : s.trend > 0 ? 10 : -5;
        const momentumBonus = s.momentum > 2 ? 15 : 0;
        const freqConsistency = (s.stdDev < s.avgGap * 0.6) ? 10 : 0;
        
        return {
          ...s,
          weight: Math.max(0.1, (cScore * 0.4) + cycleUrgency + trendBonus + momentumBonus + freqConsistency)
        };
      });
      
      const shuffled = weightedShuffle(weighted, rng);
      const selected = shuffled.slice(0, pick).map(s => s.number);
      return ensureBalancedSelection(selected, pick, config.numbers);
    }

    case "frequencyTrend":
    case "multiFactor":
    case "temporalPattern":
    case "bayesianScore":
    case "transitionScore":
    case "multiDimensionalPattern":
    case "bayesian":
    case "markov_model":
    case "quantum":
    case "lstm":
    case "xgboost":
    case "randomForest": {
      // Modelos estatísticos e heurísticos (ml-models.ts).
      // Identificadores técnicos com compatibilidade retroativa mapeados para seus respectivos motores de score.
      const models = runAllModels(stats, config);
      const nameMap: Record<string, string> = {
        // Nomes honestos
        "frequencyTrend": "FrequencyTrendScore",
        "multiFactor": "MultiFactorScore",
        "temporalPattern": "TemporalPatternScore",
        "bayesianScore": "BayesianScore",
        "transitionScore": "TransitionScore",
        "multiDimensionalPattern": "MultiDimensionalPatternScore",
        // Aliases legados
        "bayesian": "BayesianScore",
        "markov_model": "TransitionScore",
        "quantum": "MultiDimensionalPatternScore",
        "lstm": "TemporalPatternScore",
        "xgboost": "MultiFactorScore",
        "randomForest": "FrequencyTrendScore"
      };
      const modelName = nameMap[strategy];
      const model = models.find(m => m.name === modelName) || models[0];
      const topPool = model.predictions.slice(0, Math.min(pick * 1.5, model.predictions.length));
      const shuffled = shuffleWith(topPool, rng);
      return shuffled.slice(0, pick).map(p => p.number).sort((a, b) => a - b);
    }

    case "repetition":
    case "coreRepetition":
    case "coreSectors": {
      // Specialized Lotofacil strategies
      return generateSmartBet(stats, pick, rng);
    }


    default:
      return generateSmartBet(stats, pick, rng);
  }
}

// =============================================================================
// Redução de divisão de prêmio
// -----------------------------------------------------------------------------
// Nada aqui aumenta a probabilidade de acertar — sorteio é aleatório e isso foi
// medido (23 estratégias, 300 concursos reais, todas em ±1,6% do acaso).
//
// O que existe é outra alavanca: o prêmio da faixa principal é dividido entre
// todos os acertadores. Jogos que muita gente joga pagam menos quando ganham.
// Este módulo penaliza esses padrões. Em Lotofácil (1-25) TODAS as dezenas
// cabem em 1-31, então o clássico "evitar data de aniversário" não se aplica;
// o que pesa são padrões estruturais que humanos repetem.
// =============================================================================

/** Quantos dos padrões populares um jogo apresenta. 0 = nenhum. */
export function countPopularPatterns(bet: number[], lastDraw?: number[]): number {
  const s = [...bet].sort((a, b) => a - b);
  let flags = 0;

  // 1. Sequência longa consecutiva (1,2,3,4,5... ou 21..25) — o padrão mais jogado
  let run = 1;
  for (let i = 1; i < s.length; i++) {
    run = s[i] === s[i - 1] + 1 ? run + 1 : 1;
    if (run >= 5) { flags++; break; }
  }

  // 2. Progressão aritmética de passo fixo (2,4,6... / 5,10,15...)
  const diffs = new Set(s.slice(1).map((n, i) => n - s[i]));
  if (diffs.size <= 2) flags++;

  // 3. Concentração extrema em uma metade (<=5 ou >=10 dezenas num lado)
  const low = s.filter((n) => n <= 12).length;
  if (low <= 5 || low >= 10) flags++;

  // 4. Todos múltiplos de um mesmo número (múltiplos de 5, de 3...)
  for (const m of [3, 5]) if (s.every((n) => n % m === 0)) { flags++; break; }

  // 5. Espelho do último sorteio com 12+ dezenas iguais — "repetir o anterior"
  if (lastDraw && s.filter((n) => lastDraw.includes(n)).length >= 12) flags++;

  // 6. Coluna única no volante (1,6,11,16,21 ou 5,10,15,20,25)
  for (const start of [1, 2, 3, 4, 5]) {
    const col = Array.from({ length: 5 }, (_, i) => start + i * 5);
    if (col.every((n) => s.includes(n))) { flags++; break; }
  }

  return flags;
}

/**
 * Rejeita jogos com padrões populares demais e sorteia de novo.
 * Não muda a chance de acertar; muda o quanto o prêmio tende a ser dividido.
 */
export function generateWithSplitAvoidance(
  strategy: Strategy,
  stats: NumberStats[],
  config: LotteryConfig,
  options: { seed?: number; maxAttempts?: number; maxFlags?: number; lastDraw?: number[] } = {}
): { bet: number[]; attempts: number; flags: number; fellBack: boolean } {
  const maxAttempts = options.maxAttempts ?? 12;
  const maxFlags = options.maxFlags ?? 0;
  const base = options.seed ?? freshSeed();
  let bet = generateByStrategy(strategy, stats, config, undefined, { seed: deriveSeed(base, 0) });
  let flags = countPopularPatterns(bet, options.lastDraw);

  for (let i = 1; i < maxAttempts && flags > maxFlags; i++) {
    const candidate = generateByStrategy(strategy, stats, config, undefined, { seed: deriveSeed(base, i) });
    const f = countPopularPatterns(candidate, options.lastDraw);
    if (f < flags) { bet = candidate; flags = f; }
  }

  return { bet, attempts: maxAttempts, flags, fellBack: flags > maxFlags };
}
