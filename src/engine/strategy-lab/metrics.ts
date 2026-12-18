export interface StrategyMetrics {
  /** null: sem rateio oficial por concurso não existe ROI calculável. */
  roi: number | null;
  drawdown: number;
  ruinProbability: number;
  avgHits: number;
  totalSpent: number;
  /** null: prêmios não são inventados a partir de tabela fixa. */
  totalWon: number | null;
  winRate: number;
  volatility: number;
  maxConsecutiveLosses: number;
  lift: number;
  pValue: number;
  isSignificant: boolean;
  confidenceInterval?: [number, number]; // IC95%
}
