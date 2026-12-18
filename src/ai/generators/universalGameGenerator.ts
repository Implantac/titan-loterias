import { buildLotofacilProfile, distStats } from "@/engine/lotofacil/profile";
/**
 * Native AI — Universal Game Generator
 * Generates optimized games for any lottery using statistical engines
 */

import { DrawResult } from "@/data/lotteries";
import { NumberStats } from "@/engine/stats/statistics";
import { expectedHitsPerDraw, getLotteryRules } from "../knowledge/lotteriesKnowledge";
import { getStrategy } from "../knowledge/strategiesKnowledge";
import { computePatternProfile } from "../engines/patternEngine";
import {
  computeWinnerProfile,
  computePairLift,
  computeTripletLift,
  alignmentScore,
  pairLiftBonus,
  tripletLiftBonus,
  type PairLiftMap,
  type TripletLiftMap,
  type WinnerProfile,
} from "../engines/winnerProfileEngine";
import type { RiskProfile, IntentFilters, ScoredGame } from "../core/aiTypes";
import { applyScoreBonus, scoreGame } from "../engines/rankingEngine";
import { generateExtras } from "@/engine/lottery-extras";
import { createXorshift32, freshSeed, type Rng } from "../core/rng";
import { getEstimatedPrize, getMaxPossibleHits } from "@/utils/lottery-utils";
import type { UserLearningProfile } from "../engines/userLearningEngine";

interface GeneratorConfig {
  lotteryId: string;
  count: number;
  riskProfile: RiskProfile;
  filters: IntentFilters;
  stats: NumberStats[];
  draws: DrawResult[];
  rng?: Rng;
  /** Perfil de aprendizado pessoal do usuário (opcional).
   *  Aplica leve personalização: bônus para números favoritos e
   *  penalidade leve para números evitados, sem sobrepor os sinais estatísticos. */
  userProfile?: UserLearningProfile | null;
}

/** Main generation function — generates, filters and ranks games */
export function generateGames(config: GeneratorConfig): ScoredGame[] {

  const rules = getLotteryRules(config.lotteryId); // Federal: erro explícito
  // Sem rng do chamador: seed única por chamada (rajada não duplica).
  const rng: Rng = config.rng ?? createXorshift32(freshSeed());
  if (rules.positionalColumns) {
    // Super Sete: 7 colunas independentes 0–9 com repetição. Pool de dezenas
    // distintas nunca gerava 0 nem repetição — caminho próprio e honesto.
    const seen = new Set<string>();
    const games: ScoredGame[] = [];
    for (let attempt = 0; attempt < config.count * 50 && games.length < config.count; attempt++) {
      const columns = Array.from({ length: 7 }, () => Math.floor(rng.next() * 10));
      const key = columns.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      games.push(scoreGame(columns, config.lotteryId, config.stats, config.draws, config.riskProfile));
    }
    return games;
  }
  if (config.lotteryId === "lotomania") {
    // Volante 00–99; stats legados enumeram 1..100 (100 ≡ 00).
    config = { ...config, stats: config.stats.map((st) => (st.number === 100 ? { ...st, number: 0 } : st)) };
  }
  const strategy = getStrategy(config.riskProfile);
  const prevDraw = config.draws.length > 0 ? config.draws[0].numbers : undefined;

  // Sinais avançados: recência exponencial + coocorrência (afinidade)
  const recencyBoost = computeRecencyBoost(config.draws, rules.totalNumbers);
  const affinityBoost = computeAffinityBoost(config.draws, rules.totalNumbers, config.stats);

  // Perfil dos vencedores (centroide estatístico dos últimos 200 sorteios)
  // + matriz de lift de pares (coocorrências mais fortes que o acaso).
  const winnerProfile: WinnerProfile = computeWinnerProfile(config.draws, config.lotteryId, 200);
  const pairLift: PairLiftMap = computePairLift(config.draws, rules.totalNumbers, rules.pick, 200);
  const tripletLift: TripletLiftMap = computeTripletLift(config.draws, rules.totalNumbers, rules.pick, 200, 1.3);
  // Perfil vencedor compara aposta com sorteio nas mesmas dimensões (soma,
  // pares...): só faz sentido quando aposta e sorteio têm o mesmo tamanho.
  // Na Lotomania (50 vs 20) e Timemania (10 vs 7) o gate rejeitava tudo.
  const hasProfile = winnerProfile.sample >= 20 && rules.pick === rules.drawPick;

  // POSTERIOR por número: combina frequência, recência, afinidade, cycleScore,
  // tendência e lift de pares numa única "convicção" 0..1. Usado para:
  //  (a) reforçar o pool (peso ∝ (1+posterior)²)
  //  (b) exigir um "núcleo" de números fortes em cada jogo
  const posterior = computeNumberPosterior(
    config.stats, recencyBoost, affinityBoost, pairLift, rules.totalNumbers,
  );
  // top 40% dos números viram o "core" (números de alta convicção)
  const sortedByPost = [...posterior.entries()].sort((a, b) => b[1] - a[1]);
  const coreCount = Math.max(1, Math.ceil(sortedByPost.length * 0.4));
  const coreSet = new Set(sortedByPost.slice(0, coreCount).map(([n]) => n));
  // mínimo de números do core dentro de cada jogo (≈50-55% do pick para flexibilidade)
  const minCoreInGame = Math.max(2, Math.floor(rules.pick * 0.55));

  // Build weighted pool (posterior amplifica os pesos)
  const pool = buildWeightedPool(config.stats, strategy.filters, config.filters, recencyBoost, affinityBoost, posterior);

  // Pré-computações p/ rejeição rápida
  // Lotofácil: faixas empíricas (P10–P90) do histórico real em vez de faixa fixa.
  const lfProfile = config.lotteryId === "lotofacil" && config.draws.length >= 30
    ? buildLotofacilProfile(config.draws.slice(0, 500)) : null;
  // Quina / Mega-Sena: mesmas faixas empíricas (P10–P90) calculadas do histórico.
  const genericBands = !lfProfile && (config.lotteryId === "quina" || config.lotteryId === "megasena")
    ? (() => {
        const valid = config.draws.slice(0, 500).filter(d => d.numbers?.length === rules.pick);
        if (valid.length < 30) return null;
        const sums = distStats(valid.map(d => d.numbers.reduce((a, b) => a + b, 0)));
        const reps = distStats(valid.slice(0, -1).map((d, i) => d.numbers.filter(n => valid[i + 1].numbers.includes(n)).length));
        return { sums, reps };
      })()
    : null;
  const [sumLo, sumHi] = lfProfile ? [lfProfile.sum.p10, lfProfile.sum.p90]
    : genericBands ? [genericBands.sums.p10, genericBands.sums.p90] : rules.idealSumRange;
  const sumSlack = (sumHi - sumLo) * 0.25; // tolera 25% além da faixa ideal
  const [parityLo, parityHi] = rules.idealParityRange;
  // Repetição esperada da APOSTA contra o sorteio anterior. avgRepeatFromPrevious
  // é sorteio×sorteio: na Lotomania (aposta 50, sorteio 20) exigir 20–30 de
  // repetição era impossível e o gerador retornava 0 jogos.
  const expectedRep = expectedHitsPerDraw(rules);
  const [repLo, repHi] = lfProfile ? [Math.floor(lfProfile.repeat.p10), Math.ceil(lfProfile.repeat.p90)]
    : genericBands ? [Math.floor(genericBands.reps.p10), Math.ceil(genericBands.reps.p90)]
    : rules.drawPick === rules.pick ? rules.avgRepeatFromPrevious
    : [Math.max(0, Math.floor(expectedRep - 3)), Math.ceil(expectedRep + 3)];
  const prevSet = prevDraw ? new Set(prevDraw) : null;
  // assinaturas dos últimos sorteios (evita reproduzir resultado já saído)
  const recentSignatures = new Set(
    config.draws.slice(0, 50).map(d => [...d.numbers].sort((a, b) => a - b).join(",")),
  );

  // Generate candidates (10x requested count for filtering)
  // Apostas grandes (Lotomania: 50 dezenas) custam muito por candidato:
  // teto menor mantém a geração responsiva sem mudar as regras.
  const candidateCount = rules.pick > 15
    ? Math.max(config.count * 20, 100)
    : Math.max(config.count * 20, 500);

  const candidates: number[][] = [];

  for (let attempt = 0; attempt < candidateCount * 4 && candidates.length < candidateCount; attempt++) {
    const game = weightedSample(pool, rules.pick, rng);


    if (!game) continue;

    // Quick filter

    if (config.filters.customNumbers) {
      const gameSet = new Set(game);
      if (!config.filters.customNumbers.every(n => gameSet.has(n))) continue;
    }
    if (config.filters.excludeNumbers) {
      if (game.some(n => config.filters.excludeNumbers!.includes(n))) continue;
    }

    // Rejeição rápida por soma fora da faixa histórica (com slack)
    const gameSum = game.reduce((a, b) => a + b, 0);
    if (gameSum < sumLo - sumSlack || gameSum > sumHi + sumSlack) continue;

    // Rejeição rápida por paridade extrema
    const evenCount = game.filter(n => n % 2 === 0).length;
    if (evenCount < Math.max(0, parityLo - 1) || evenCount > Math.min(rules.pick, parityHi + 1)) continue;

    // Repetição vs sorteio anterior fora da faixa histórica
    if (prevSet) {
      let rep = 0;
      for (const n of game) if (prevSet.has(n)) rep++;
      if (rep < Math.max(0, repLo - 1) || rep > Math.min(rules.pick, repHi + 1)) continue;
    }

    // Rejeita combinações já sorteadas recentemente
    if (recentSignatures.has(game.join(","))) continue;

    // Rejeita concentração extrema numa única dezena (>60% em uma década)
    // — só faz sentido quando o universo tem múltiplas dezenas (>10 números).
    const hasMultipleDecades = rules.totalNumbers > 10;
    if (hasMultipleDecades) {
      const decadeBuckets = Math.max(2, Math.ceil(rules.totalNumbers / 10));
      const decadeCounts = new Array(decadeBuckets).fill(0);
      for (const n of game) decadeCounts[Math.min(Math.floor((n - (rules.universeMin ?? 1)) / 10), decadeBuckets - 1)]++;
      if (Math.max(...decadeCounts) > Math.ceil(rules.pick * 0.6)) continue;
    }

    const pattern = computePatternProfile(game, config.lotteryId, prevDraw);

    // Apply filters
    if (config.filters.balanceParity && pattern.parityBalance < 0.5) continue;
    if (config.filters.avoidSequences && pattern.sequencePenalty < 0.5) continue;
    if (pattern.sumProximity < 0.3) continue; // always filter extreme sums
    if (hasMultipleDecades && pattern.decadeBalance < 0.35) continue; // exige variedade de décadas

    // GATE pelo perfil dos vencedores: descarta jogos muito desalinhados
    if (hasProfile) {
      const align = alignmentScore(game, winnerProfile, config.lotteryId, prevDraw);
      if (align < 0.55) continue;
    }

    // CORE GATE: exige que pelo menos minCoreInGame números venham do top-40%
    // de convicção (posterior). Elimina jogos "aleatórios" com muitos números fracos.
    let coreInGame = 0;
    for (const n of game) if (coreSet.has(n)) coreInGame++;
    if (coreInGame < minCoreInGame) continue;

    candidates.push(game);
  }

  // Score base (breakdown ponderado de scoreGame) e refino por annealing
  // ANTES dos bônus: antes o annealing re-pontuava só a base e descartava
  // silenciosamente bônus e explicações já aplicados.
  let scored = candidates.map(g =>
    scoreGame(g, config.lotteryId, config.stats, config.draws, config.riskProfile)
  );
  scored.sort((a, b) => b.totalScore - a.totalScore);
  const topK = Math.min(scored.length, Math.max(config.count * 3, 15));
  const universeMin = rules.universeMin ?? 1;
  const universe = Array.from({ length: rules.totalNumbers }, (_, i) => i + universeMin);
  for (let i = 0; i < topK; i++) {
    scored[i] = simulatedAnnealing(scored[i], universe, config, 40, rng);
  }
  // Annealing pode convergir para o mesmo jogo: deduplica mantendo o melhor.
  {
    const byKey = new Map<string, ScoredGame>();
    for (const g of scored) {
      const key = g.numbers.join(",");
      const prev = byKey.get(key);
      if (!prev || g.totalScore > prev.totalScore) byKey.set(key, g);
    }
    scored = [...byKey.values()];
  }
  scored.sort((a, b) => b.totalScore - a.totalScore);
  scored = scored.slice(0, Math.max(config.count * 10, 50));

  // Bônus nomeados sobre os números finais. Cada um entra no breakdown com
  // o delta realmente aplicado (applyScoreBonus) — nada de +27..43 pts
  // sem explicação. Sem bônus Monte Carlo: contra sorteios uniformes a
  // distribuição de acertos é hipergeométrica idêntica para todo jogo do
  // mesmo tamanho; o "bônus" era ruído de amostragem.
  const backtestWindow = config.draws.slice(0, 50);
  const expectedHits = expectedHitsPerDraw(rules);
  const rareThreshold = Math.ceil(rules.drawPick * 0.6);
  for (const s of scored) {
    const set = new Set(s.numbers);
    let hits = 0, rare = 0;
    for (const d of backtestWindow) {
      const h = d.numbers.filter(n => set.has(n)).length;
      hits += h;
      if (h >= rareThreshold) rare++;
    }
    const avgHits = backtestWindow.length > 0 ? hits / backtestWindow.length : 0;
    const performance = expectedHits > 0 ? avgHits / expectedHits : 1;
    applyScoreBonus(s, "Histórico recente (50 sorteios)",
      Math.max(-8, Math.min(12, (performance - 1) * 20 + rare * 2)));

    if (hasProfile) {
      const align = alignmentScore(s.numbers, winnerProfile, config.lotteryId, prevDraw);
      const pairs = pairLiftBonus(s.numbers, pairLift);
      applyScoreBonus(s, "Alinhamento com perfil histórico", (align - 0.6) * 25);
      applyScoreBonus(s, "Pares com coocorrência histórica", pairs * 10);
      s.explanation.push(`🎯 Alinhamento com perfil vencedor: ${Math.round(align * 100)}%`);
      if (pairs > 0.15) s.explanation.push(`🔗 Contém pares com coocorrência forte (lift médio elevado)`);
    }

    let postSum = 0;
    for (const n of s.numbers) postSum += posterior.get(n) ?? 0;
    const postAvg = postSum / s.numbers.length;
    applyScoreBonus(s, "Convicção média dos números (posterior)", (postAvg - 0.5) * 20);
    if (postAvg >= 0.7) s.explanation.push(`🧠 Núcleo de alta convicção (posterior médio ${(postAvg * 100).toFixed(0)}%)`);

    const tripBoost = tripletLiftBonus(s.numbers, tripletLift);
    applyScoreBonus(s, "Trios com coocorrência histórica", tripBoost * 12);
    if (tripBoost > 0.25) s.explanation.push(`🧬 Contém trios com coocorrência incomum (Markov-2)`);

    if (config.userProfile && config.userProfile.totalGamesGenerated >= 5) {
      const favs = new Set(config.userProfile.favoriteNumbers);
      const avoid = new Set(config.userProfile.avoidedNumbers);
      let favHits = 0, avoidHits = 0;
      for (const n of s.numbers) {
        if (favs.has(n)) favHits++;
        if (avoid.has(n)) avoidHits++;
      }
      applyScoreBonus(s, "Personalização (favoritos/evitados)",
        Math.min(4, favHits * 0.8) - Math.min(3, avoidHits * 0.8));
      if (favHits >= 3) s.explanation.push(`👤 Contém ${favHits} números favoritos do seu histórico`);
    }

    const pat = computePatternProfile(s.numbers, config.lotteryId, prevDraw);
    applyScoreBonus(s, "Padrões estruturais (primos/Fibonacci/dispersão/delta/dígitos)",
      pat.primeBalance * 5 + pat.fibonacciBalance * 3 + pat.dispersalScore * 3 +
      pat.deltaScore * 4 + pat.terminalDigitBalance * 3 + pat.highLowBalance * 3 +
      pat.rootDigitBalance * 2);
    if (pat.primeBalance >= 0.85) s.explanation.push(`🔢 Proporção de primos dentro do padrão histórico`);
    if (pat.deltaScore >= 0.8) s.explanation.push(`📐 Delta System saudável (gaps bem distribuídos)`);
  }
  scored.sort((a, b) => b.totalScore - a.totalScore);

  // VALIDAÇÃO PÓS-GERAÇÃO: mini-backtest descritivo (não altera o score).
  {
    const valWindow = config.draws.slice(0, 100);
    const maxHits = getMaxPossibleHits(config.lotteryId, rules.pick);
    const prizedTiers: number[] = [];
    for (let h = 0; h <= maxHits; h++) {
      if (getEstimatedPrize(config.lotteryId, h)) prizedTiers.push(h);
    }
    const expHits = expectedHitsPerDraw(rules);
    for (const s of scored) {
      const set = new Set(s.numbers);
      let total = 0, best = 0, prized = 0, close = 0;
      for (const d of valWindow) {
        const h = d.numbers.filter(n => set.has(n)).length;
        total += h;
        if (h > best) best = h;
        if (prizedTiers.includes(h)) prized++;
        else if (prizedTiers.some(t => t - h === 1)) close++;
      }
      const avg = valWindow.length > 0 ? total / valWindow.length : 0;
      s.validation = {
        window: valWindow.length,
        avgHits: Math.round(avg * 100) / 100,
        bestHits: best,
        prizedCount: prized,
        closeMissCount: close,
        expectedHits: Math.round(expHits * 100) / 100,
        lift: expHits > 0 ? Math.round((avg / expHits) * 100) / 100 : 1,
      };
      if ((rules.drawsPerContest ?? 1) > 1) {
        s.explanation.push("Dupla Sena: a aposta concorre nos 2 sorteios do concurso; esta contagem usa só 1 deles (o 2º não vem na base), então é parcial.");
      }
    }
  }

  const selected = selectDiverse(scored, config.count, rules.pick);
  // Extras obrigatórios (trevos/mês/time) fazem parte da aposta: sem eles o
  // jogo está incompleto e não pode ser apresentado como válido.
  for (const game of selected) {
    game.extras = generateExtras(config.lotteryId, () => rng.next());
    for (const extra of game.extras) {
      game.explanation.push(`${extra.label}: ${extra.value}`);
    }
  }
  return selected;
}

/**
 * Simulated annealing: troca 1 número por iteração, aceita melhoras sempre
 * e pioras com probabilidade exp(-Δ/T). T decai geometricamente.
 * Mantém o melhor visto ao longo do percurso.
 */
function simulatedAnnealing(
  game: ScoredGame,
  universe: number[],
  config: GeneratorConfig,
  iterations: number,
  rng?: Rng,
): ScoredGame {
  const rnd = rng ?? { next: () => Math.random() };
  let current = game;
  let best = game;
  let T = 6; // temperatura inicial em "pontos de score"
  const cooling = 0.92;

  for (let iter = 0; iter < iterations; iter++) {
    // escolhe posição aleatória e candidato aleatório fora do jogo
    const pos = Math.floor(rnd.next() * current.numbers.length);
    const cand = universe[Math.floor(rnd.next() * universe.length)];
    if (current.numbers.includes(cand)) { T *= cooling; continue; }
    if (config.filters.excludeNumbers?.includes(cand)) { T *= cooling; continue; }
    // Números fixos pedidos pelo usuário não podem ser trocados pelo refino.
    if (config.filters.customNumbers?.includes(current.numbers[pos])) { T *= cooling; continue; }

    const next = [...current.numbers];
    next[pos] = cand;
    const proposed = scoreGame(next, config.lotteryId, config.stats, config.draws, config.riskProfile);
    const delta = proposed.totalScore - current.totalScore;

    if (delta >= 0 || rnd.next() < Math.exp(delta / Math.max(0.1, T))) {
      current = proposed;
      if (proposed.totalScore > best.totalScore) best = proposed;
    }
    T *= cooling;
  }
  return best;
}


/** Build weighted number pool based on strategy and stats */
function buildWeightedPool(
  stats: NumberStats[],
  strategyFilters: { hotBias: number; coldBias: number },
  intentFilters: IntentFilters,
  recencyBoost: Map<number, number>,
  affinityBoost: Map<number, number>,
  posterior?: Map<number, number>,
): { number: number; weight: number }[] {
  return stats.map(s => {
    let weight = 1;

    // Frequency weighting
    if (s.status === "hot") weight += strategyFilters.hotBias * 3;
    else if (s.status === "cold") weight += strategyFilters.coldBias * 3;

    // Trend boost
    if (s.trend > 0) weight += s.trend * 0.3;

    // Cycle due boost
    if (s.cycleScore > 1) weight += (s.cycleScore - 1) * 1.5;

    // Momentum
    if (s.momentum > 0) weight += s.momentum * 0.002;

    // Recência exponencial: sorteios recentes têm peso maior
    weight += (recencyBoost.get(s.number) ?? 0) * 2.5;

    // Afinidade: coocorrência com números atualmente "quentes"
    weight += (affinityBoost.get(s.number) ?? 0) * 1.8;

    // POSTERIOR (convicção combinada): amplifica não-linearmente
    if (posterior) {
      const p = posterior.get(s.number) ?? 0;
      weight *= (1 + p) * (1 + p);
    }

    // Intent-specific
    if (intentFilters.prioritizeHot && s.status === "hot") weight *= 1.5;
    if (intentFilters.prioritizeCold && s.status === "cold") weight *= 1.5;

    // Exclude
    if (intentFilters.excludeNumbers?.includes(s.number)) weight = 0;

    return { number: s.number, weight: Math.max(0.01, weight) };
  });
}

/**
 * Posterior por número: combina sinais já existentes (freq z-score, recência,
 * afinidade, cycleScore, tendência) + média de pair-lift do número com os
 * "quentes" do momento. Normalizado para 0..1.
 */
function computeNumberPosterior(
  stats: NumberStats[],
  recency: Map<number, number>,
  affinity: Map<number, number>,
  pairLift: PairLiftMap,
  totalNumbers: number,
): Map<number, number> {
  const freqs = stats.map(s => s.frequency);
  const mean = freqs.reduce((a, b) => a + b, 0) / Math.max(1, freqs.length);
  const std = Math.sqrt(
    freqs.reduce((s, f) => s + (f - mean) ** 2, 0) / Math.max(1, freqs.length),
  ) || 1;
  const hot = stats.filter(s => s.status === "hot").map(s => s.number);

  const raw = new Map<number, number>();
  for (const s of stats) {
    const fz = (s.frequency - mean) / std;           // -∞..+∞
    const rec = recency.get(s.number) ?? 0;          // 0..1
    const aff = affinity.get(s.number) ?? 0;         // 0..1
    const cyc = Math.max(0, (s.cycleScore || 1) - 1); // due bonus
    const trd = Math.max(0, s.trend || 0);            // upward trend
    // média de pair-lift contra os quentes (excluindo self)
    let pairAvg = 0, pairN = 0;
    const row = pairLift.get(s.number);
    if (row) {
      for (const h of hot) {
        if (h === s.number) continue;
        const a = Math.min(s.number, h), b = Math.max(s.number, h);
        const lv = pairLift.get(a)?.get(b);
        if (lv !== undefined) { pairAvg += lv; pairN++; }
      }
      if (pairN > 0) pairAvg /= pairN;
    }
    const pairBonus = Math.max(0, pairAvg - 1); // só lift acima de 1

    const score =
      0.30 * Math.tanh(fz * 0.6) +   // -0.3..+0.3 saturado
      0.25 * rec +
      0.15 * aff +
      0.15 * cyc +
      0.10 * Math.min(1, trd) +
      0.15 * Math.min(1, pairBonus);
    raw.set(s.number, score);
  }
  // normaliza para 0..1
  let lo = Infinity, hi = -Infinity;
  for (const v of raw.values()) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = hi - lo || 1;
  const out = new Map<number, number>();
  for (let n = 1; n <= totalNumbers; n++) {
    const v = raw.get(n) ?? lo;
    out.set(n, (v - lo) / span);
  }
  return out;
}

/** Pesa cada número por aparições recentes com decaimento exponencial (meia-vida ~ 20 sorteios) */
function computeRecencyBoost(draws: DrawResult[], totalNumbers: number): Map<number, number> {
  const map = new Map<number, number>();
  const window = Math.min(draws.length, 80);
  const halfLife = 20;
  const decay = Math.log(2) / halfLife;
  let normMax = 0;
  for (let n = 1; n <= totalNumbers; n++) map.set(n, 0);
  for (let i = 0; i < window; i++) {
    const w = Math.exp(-decay * i);
    for (const num of draws[i]?.numbers ?? []) {
      const prev = map.get(num) ?? 0;
      const next = prev + w;
      map.set(num, next);
      if (next > normMax) normMax = next;
    }
  }
  if (normMax > 0) {
    for (const [k, v] of map) map.set(k, v / normMax);
  }
  return map;
}

/** Boost por coocorrência: números que historicamente caem junto com os "quentes" atuais */
function computeAffinityBoost(
  draws: DrawResult[],
  totalNumbers: number,
  stats: NumberStats[]
): Map<number, number> {
  const map = new Map<number, number>();
  for (let n = 1; n <= totalNumbers; n++) map.set(n, 0);
  const hotSet = new Set(stats.filter(s => s.status === "hot").map(s => s.number));
  if (hotSet.size === 0 || draws.length === 0) return map;
  const window = Math.min(draws.length, 100);
  let normMax = 0;
  for (let i = 0; i < window; i++) {
    const nums = draws[i]?.numbers ?? [];
    let hotsInDraw = 0;
    for (const n of nums) if (hotSet.has(n)) hotsInDraw++;
    if (hotsInDraw === 0) continue;
    const w = hotsInDraw / nums.length;
    for (const n of nums) {
      if (hotSet.has(n)) continue;
      const next = (map.get(n) ?? 0) + w;
      map.set(n, next);
      if (next > normMax) normMax = next;
    }
  }
  if (normMax > 0) {
    for (const [k, v] of map) map.set(k, v / normMax);
  }
  return map;
}

/** Weighted random sampling without replacement */
function weightedSample(
  pool: { number: number; weight: number }[],
  pick: number,
  rng?: Rng
): number[] | null {

  const available = pool.filter(p => p.weight > 0);

  // Fallback: se os filtros deixaram poucos candidatos,
  // tenta um amostrador uniforme (resiliente) em vez de retornar null.
  if (available.length < pick) {
    const fallback = pool
      .filter(p => p.weight > 0)
      .map(p => p.number);
    if (fallback.length < pick) return null;

    // Fisher–Yates shuffle com uniformidade
    const arr = [...fallback];
    const rnd = rng ?? { next: () => Math.random() };
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }

    return arr.slice(0, pick).sort((a, b) => a - b);
  }

  const selected: number[] = [];
  const remaining = [...available];

  const rnd = rng ?? { next: () => Math.random() };
  for (let i = 0; i < pick; i++) {
    const totalWeight = remaining.reduce((s, p) => s + p.weight, 0);
    let r = rnd.next() * totalWeight;


    let idx = 0;
    for (; idx < remaining.length; idx++) {
      r -= remaining[idx].weight;
      if (r <= 0) break;
    }
    idx = Math.min(idx, remaining.length - 1);
    selected.push(remaining[idx].number);
    remaining.splice(idx, 1);
  }

  return selected.sort((a, b) => a - b);
}

/** Select diverse set of games — avoid too-similar combinations */
function selectDiverse(scored: ScoredGame[], count: number, pick: number): ScoredGame[] {
  if (scored.length <= count) return scored;

  const selected: ScoredGame[] = [scored[0]];
  const minDiff = Math.max(2, Math.floor(pick * 0.3));

  for (const game of scored.slice(1)) {
    if (selected.length >= count) break;

    // Check diversity from all selected
    const isDiverse = selected.every(sel => {
      const setA = new Set(sel.numbers);
      const overlap = game.numbers.filter(n => setA.has(n)).length;
      return pick - overlap >= minDiff;
    });

    if (isDiverse) selected.push(game);
  }

  // Fill remaining if diversity was too strict
  if (selected.length < count) {
    for (const game of scored) {
      if (selected.length >= count) break;
      if (!selected.includes(game)) selected.push(game);
    }
  }

  return selected;
}
