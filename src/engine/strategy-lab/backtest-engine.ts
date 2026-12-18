import { DrawResult, LotteryConfig } from "@/data/lotteries";
import { StrategyMetrics } from "./metrics";
import { analyzeEvidence } from "@/engine/stats/evidence-engine";
import { matchBetAgainstDraw } from "@/utils/lottery-utils";

export interface BacktestResult {
  strategyId: string;
  strategyName: string;
  metrics: StrategyMetrics;
  history: {
    concurso: number;
    hits: number;
    isPrize: boolean;
    /** Custo acumulado (negativo). Não é patrimônio: sem rateio oficial
     *  por concurso, prêmio e ROI não são calculáveis — e não inventamos. */
    equity: number;
  }[];
}

/** Faixa mínima premiada por modalidade (só para contar "premiou", sem valor). */
const MIN_PRIZE_HITS: Record<string, number> = {
  megasena: 4, lotofacil: 11, quina: 2, lotomania: 15, duplasena: 3,
  timemania: 3, diadesorte: 4, supersete: 3, maismilionaria: 2,
};

/**
 * Conferência descritiva de jogos FIXOS contra sorteios passados.
 *
 * Não é backtest walk-forward: os jogos chegam prontos (gerados com o
 * histórico que o chamador tinha) e são conferidos nos mesmos sorteios —
 * leitura in-sample, não evidência de desempenho futuro. Para avaliação
 * sem lookahead use o backtest oficial (engine/validation/backtestRunner,
 * held-out). O antigo "shuffled test" foi removido: embaralhar a ordem dos
 * sorteios não muda o total de acertos de jogos fixos, logo não media nada.
 */
export function runBacktest(
  strategyId: string,
  strategyName: string,
  games: number[][],
  draws: DrawResult[],
  config: LotteryConfig,
  ticketCost: number,
  initialBankroll: number = 1000,
): BacktestResult {
  const minPrize = MIN_PRIZE_HITS[config.id] ?? Math.max(1, config.pick - 2);
  const sortedDraws = [...draws].sort((a, b) => a.concurso - b.concurso);

  const history: BacktestResult["history"] = [];
  let cumulativeCost = 0;
  const hitCounts: Record<number, number> = {};

  for (const draw of sortedDraws) {
    let drawHits = 0;
    let isPrize = false;
    for (const game of games) {
      const { hits } = matchBetAgainstDraw(game, draw.numbers, config.id);
      drawHits = Math.max(drawHits, hits);
      hitCounts[hits] = (hitCounts[hits] || 0) + 1;
      if (hits >= minPrize || (config.id === "lotomania" && hits === 0)) isPrize = true;
    }
    cumulativeCost += games.length * ticketCost;
    history.push({
      concurso: draw.concurso,
      hits: drawHits,
      isPrize,
      equity: initialBankroll - cumulativeCost,
    });
  }

  const totalSpent = cumulativeCost;
  let maxConsecutiveLosses = 0;
  let currentLossStreak = 0;
  for (const h of history) {
    if (!h.isPrize) {
      currentLossStreak++;
      maxConsecutiveLosses = Math.max(maxConsecutiveLosses, currentLossStreak);
    } else {
      currentLossStreak = 0;
    }
  }

  const totalObservedHits = Object.entries(hitCounts)
    .reduce((acc, [hits, count]) => acc + Number(hits) * count, 0);
  const evidence = analyzeEvidence(totalObservedHits, games, sortedDraws, config, 10000);

  const metrics: StrategyMetrics = {
    roi: null,
    drawdown: 0,
    ruinProbability: 0,
    avgHits: history.reduce((s, h) => s + h.hits, 0) / (history.length || 1),
    totalSpent,
    totalWon: null,
    winRate: (history.filter((h) => h.isPrize).length / (history.length || 1)) * 100,
    volatility: 0,
    maxConsecutiveLosses,
    lift: evidence.lift,
    pValue: evidence.pValue,
    isSignificant: evidence.isSignificant,
    confidenceInterval: evidence.confidenceInterval,
  };

  return { strategyId, strategyName, metrics, history };
}
