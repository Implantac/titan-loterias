import { NumberStats, computeFrequencyStats } from "@/engine/stats/statistics";
import { DrawResult, LotteryConfig } from "@/data/lotteries";
import { generateByStrategy, Strategy, STRATEGIES } from "@/engine/strategies";
import { deriveSeed } from "@/engine/rng";
import { hashStringToSeed } from "@/ai/core/rng";
import { matchBetAgainstDraw } from "@/utils/lottery-utils";

// ═══════════════════════════════════════════════════════
// Backtest walk-forward de estratégias
// Para cada sorteio-alvo, as estatísticas são recalculadas SÓ com os
// concursos anteriores a ele (sem lookahead) e o jogo é gerado com seed
// derivada de estratégia+concurso+índice (reproduzível).
// Sem prêmios inventados: sem rateio oficial por concurso não há ROI,
// então `profit` é null em vez de um número fabricado.
// ═══════════════════════════════════════════════════════

export interface BacktestResult {
  strategy: Strategy;
  label: string;
  totalTests: number;
  hitDistribution: Record<number, number>;
  avgHits: number;
  bestHit: number;
  winRate: number; // % with minimum prize hits
  /** Sempre null: ROI exige rateio oficial, que a base não traz por concurso. */
  profit: number | null;
  consistency: number; // 0-1
  streaks: { bestWin: number; worstLoss: number };
}

export interface BacktestConfig {
  strategies: Strategy[];
  testWindow: number; // how many recent draws to test
  betsPerDraw: number; // bets generated per draw
  minPrizeHits: number; // minimum hits to count as "win"
}

export function runBacktest(
  _stats: NumberStats[],
  config: LotteryConfig,
  draws: DrawResult[],
  btConfig: BacktestConfig
): BacktestResult[] {
  if (config.id === "federal") {
    throw new Error("Federal não é suportada por este backtest: é bilhete numerado, sem volante de dezenas.");
  }
  const sorted = [...draws].sort((a, b) => b.concurso - a.concurso);
  const testDraws = sorted.slice(0, btConfig.testWindow);

  // Estatísticas walk-forward por alvo, compartilhadas entre estratégias:
  // só concursos estritamente anteriores ao alvo entram no cálculo.
  const statsByConcurso = new Map<number, NumberStats[]>();
  for (const target of testDraws) {
    const history = sorted.filter((d) => d.concurso < target.concurso);
    if (history.length >= 10) {
      statsByConcurso.set(target.concurso, computeFrequencyStats(history, config.numbers));
    }
  }

  const results: BacktestResult[] = [];

  for (const strategy of btConfig.strategies) {
    const stratInfo = STRATEGIES.find(s => s.id === strategy);
    const hitDist: Record<number, number> = {};
    let totalHits = 0;
    let bestHit = 0;
    let wins = 0;
    let totalTests = 0;
    let currentStreak = 0;
    let bestWinStreak = 0;
    let currentLossStreak = 0;
    let worstLossStreak = 0;
    const hitValues: number[] = [];

    for (const draw of testDraws) {
      const stats = statsByConcurso.get(draw.concurso);
      if (!stats) continue; // histórico insuficiente antes do alvo
      for (let b = 0; b < btConfig.betsPerDraw; b++) {
        const seed = deriveSeed(
          hashStringToSeed(`${config.id}:${strategy}:${draw.concurso}`), b);
        const bet = generateByStrategy(strategy, stats, config, undefined, { seed });
        const { hits } = matchBetAgainstDraw(bet, draw.numbers, config.id);

        hitDist[hits] = (hitDist[hits] || 0) + 1;
        hitValues.push(hits);
        totalHits += hits;
        totalTests++;
        if (hits > bestHit) bestHit = hits;

        // Lotomania também premia 0 acertos.
        const isWin = hits >= btConfig.minPrizeHits || (config.id === "lotomania" && hits === 0);
        if (isWin) {
          wins++;
          currentStreak++;
          if (currentStreak > bestWinStreak) bestWinStreak = currentStreak;
          currentLossStreak = 0;
        } else {
          currentLossStreak++;
          if (currentLossStreak > worstLossStreak) worstLossStreak = currentLossStreak;
          currentStreak = 0;
        }
      }
    }

    const avgHits = totalTests > 0 ? totalHits / totalTests : 0;
    const winRate = totalTests > 0 ? (wins / totalTests) * 100 : 0;
    const variance = hitValues.length > 0
      ? hitValues.reduce((s, h) => s + (h - avgHits) ** 2, 0) / hitValues.length
      : 0;
    const consistency = avgHits > 0 ? Math.max(0, 1 - Math.sqrt(variance) / avgHits) : 0;

    results.push({
      strategy,
      label: stratInfo?.label || strategy,
      totalTests,
      hitDistribution: hitDist,
      avgHits: Math.round(avgHits * 1000) / 1000,
      bestHit,
      winRate: Math.round(winRate * 100) / 100,
      profit: null,
      consistency: Math.round(consistency * 1000) / 1000,
      streaks: { bestWin: bestWinStreak, worstLoss: worstLossStreak },
    });
  }

  return results.sort((a, b) => b.winRate - a.winRate);
}
