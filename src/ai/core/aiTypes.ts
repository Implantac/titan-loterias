/**
 * Native AI Core — Types & Interfaces
 * Central type definitions for the entire AI system
 */

import { DrawResult, LotteryConfig } from "@/data/lotteries";
import { NumberStats } from "@/engine/stats/statistics";
import type { LotteryExtra } from "@/engine/lottery-extras";

// ═══════════════════════════════════════════════════════
// INTENT TYPES
// ═══════════════════════════════════════════════════════

export type AIIntent =
  | "generate_games"
  | "create_wheeling"
  | "simulate"
  | "analyze_history"
  | "rank_games"
  | "explain_strategy"
  | "compare_games"
  | "suggest_strategy";

export type RiskProfile =
  | "conservative"
  | "balanced"
  | "aggressive"
  | "statistical"
  | "exploratory"
  | "max_coverage"
  | "anti_popular"
  | "pro_bettor"
  | "monte_carlo"
  | "prime_focus";

export interface ParsedIntent {
  intent: AIIntent;
  lotteryId: string | null;
  quantity: number;
  riskProfile: RiskProfile;
  filters: IntentFilters;
  historyWindow: number;
  wheelingBase: number | null;
  rawInput: string;
  confidence: number;
}

export interface IntentFilters {
  avoidSequences: boolean;
  balanceParity: boolean;
  balanceHighLow: boolean;
  prioritizeHot: boolean;
  prioritizeCold: boolean;
  frameCenter: boolean;
  limitRepetition: boolean;
  customNumbers?: number[];
  excludeNumbers?: number[];
}

// ═══════════════════════════════════════════════════════
// ENGINE RESULT TYPES
// ═══════════════════════════════════════════════════════

export interface ScoreComponent {
  name: string;
  /** Contribuição em pontos para totalScore (pode ser negativa). */
  points: number;
}

export interface ScoredGame {
  numbers: number[];
  scores: GameScores;
  totalScore: number;
  /** Componentes em pontos que somam exatamente totalScore (AGENTS.md). */
  scoreBreakdown: ScoreComponent[];
  /** Extras obrigatórios (trevos/mês/time), quando a modalidade exige. */
  extras?: LotteryExtra[];
  grade: "S" | "A" | "B" | "C" | "D" | "F";
  explanation: string[];
  /** Backtest pós-geração contra os últimos N sorteios (opcional). */
  validation?: {
    window: number;
    avgHits: number;
    bestHits: number;
    prizedCount: number;        // sorteios em que o jogo bateria alguma faixa premiada
    closeMissCount: number;     // sorteios em que faltou 1 nº para uma faixa premiada
    expectedHits: number;       // baseline (pick²/total)
    lift?: number;              // Lift real observado (evidência estatística)
  };
}

export interface GameScores {
  statistical: number;   // 0-100
  structural: number;    // 0-100
  coverage: number;      // 0-100
  diversity: number;     // 0-100
  strategyFit: number;   // 0-100
  probability: number;   // 0-100
}

export interface PatternAnalysis {
  parityRatio: { even: number; odd: number };
  sumValue: number;
  sumZone: "low" | "normal" | "high";
  rowDistribution: number[];
  colDistribution: number[];
  frameCount: number;
  centerCount: number;
  maxSequence: number;
  consecutivePairs: number;
  highLowRatio: { high: number; low: number };
  primeCount: number;
  fibonacciCount: number;
  repeatFromPrevious: number;
}

export interface SimulationResult {
  totalSimulations: number;
  games: SimulatedGameResult[];
  avgHits: number;
  hitDistribution: Record<number, number>;
  bestGame: { numbers: number[]; avgHits: number };
  worstGame: { numbers: number[]; avgHits: number };
  strategyComparison?: StrategyComparison[];
}

export interface SimulatedGameResult {
  numbers: number[];
  avgHits: number;
  maxHits: number;
  minHits: number;
  hitDistribution: Record<number, number>;
  stabilityScore: number;
}

export interface StrategyComparison {
  strategy: string;
  avgHits: number;
  maxHits: number;
  winRate: Record<number, number>;
}

// ═══════════════════════════════════════════════════════
// WHEELING TYPES
// ═══════════════════════════════════════════════════════

export interface WheelingRequest {
  lotteryId: string;
  baseNumbers: number[];
  guarantee: number;         // min points guaranteed
  pick: number;              // numbers per game
}

export interface WheelingResult {
  games: number[][];
  baseNumbers: number[];
  totalGames: number;
  guarantee: number;
  estimatedCost: number;
  coverageValidation: CoverageValidation;
  explanation: string;
}

export interface CoverageValidation {
  valid: boolean;
  coveragePercent: number;
  worstCase: number;
  testedCombinations: number;
}

// ═══════════════════════════════════════════════════════
// TYPE GUARDS (bordas / runtime validation)
// ═══════════════════════════════════════════════════════

function isFiniteNumber(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null;
}

export function isCoverageValidation(x: unknown): x is CoverageValidation {
  if (!isRecord(x)) return false;
  return (
    typeof x.valid === "boolean" &&
    isFiniteNumber(x.coveragePercent) &&
    isFiniteNumber(x.worstCase) &&
    isFiniteNumber(x.testedCombinations)
  );
}

export function isWheelingRequest(x: unknown): x is WheelingRequest {
  if (!isRecord(x)) return false;
  return (
    typeof x.lotteryId === "string" &&
    Array.isArray(x.baseNumbers) &&
    x.baseNumbers.every((n) => isFiniteNumber(n)) &&
    isFiniteNumber(x.guarantee) &&
    isFiniteNumber(x.pick)
  );
}

export function isWheelingResult(x: unknown): x is WheelingResult {
  if (!isRecord(x)) return false;
  const xr = x as unknown as Partial<WheelingResult>;

  const gamesOk = Array.isArray(xr.games) && xr.games.every((g) => Array.isArray(g) && g.every((n) => isFiniteNumber(n)));

  return (
    gamesOk &&
    Array.isArray(xr.baseNumbers) &&
    xr.baseNumbers.every((n) => isFiniteNumber(n)) &&
    isFiniteNumber(xr.totalGames) &&
    isFiniteNumber(xr.guarantee) &&
    isFiniteNumber(xr.estimatedCost) &&
    isCoverageValidation(xr.coverageValidation) &&
    typeof xr.explanation === "string"
  );
}

export function isAIRequest(x: unknown): x is AIRequest {

  if (!isRecord(x)) return false;
  if (typeof x.input !== "string") return false;
  if (x.lotteryId !== undefined && typeof x.lotteryId !== "string") return false;
  if (x.existingGames !== undefined) {
    if (!Array.isArray(x.existingGames) || !x.existingGames.every((g) => Array.isArray(g))) return false;
  }
  if (x.draws !== undefined && !Array.isArray(x.draws)) return false;
  if (x.stats !== undefined && !Array.isArray(x.stats)) return false;
  return true;
}

export function isAIResponse(x: unknown): x is AIResponse {
  if (!isRecord(x)) return false;
  const xr = x as unknown as Partial<AIResponse>;

  if (typeof xr.intent !== "string") return false;
  if (typeof xr.explanation !== "string") return false;
  if (!Array.isArray(xr.suggestions)) return false;
  if (!isRecord(xr.metadata)) return false;

  return true;
}



// ═══════════════════════════════════════════════════════
// ORCHESTRATOR TYPES
// ═══════════════════════════════════════════════════════

export interface AIRequest {
  input: string;
  lotteryId?: string;
  draws?: DrawResult[];
  stats?: NumberStats[];
  config?: LotteryConfig;
  existingGames?: number[][];
  /** Perfil de aprendizado do usuário (opcional). Quando presente e com histórico
   * suficiente, o gerador aplica uma pequena personalização (favoritos/evitados). */
  userProfile?: {
    favoriteNumbers: number[];
    avoidedNumbers: number[];
    preferredStrategies: string[];
    bestPerformingStrategy: string | null;
    riskProfile: string;
    totalGamesGenerated: number;
    avgScoreByStrategy: Record<string, number>;
  } | null;
}

export interface AIResponse {
  intent: AIIntent;
  games?: ScoredGame[];
  wheeling?: WheelingResult;
  simulation?: SimulationResult;
  analysis?: HistoricalAnalysis;
  ranking?: ScoredGame[];
  explanation: string;
  suggestions: string[];
  metadata: ResponseMetadata;
}

export interface HistoricalAnalysis {
  window: number;
  hotNumbers: number[];
  coldNumbers: number[];
  dueNumbers: number[];
  avgSum: number;
  avgEven: number;
  avgRepeat: number;
  patterns: string[];
  recommendations: string[];
}

export interface ResponseMetadata {
  processingTimeMs: number;
  enginesUsed: string[];
  confidence: number;
  cached: boolean;
}

// ═══════════════════════════════════════════════════════
// LOTTERY KNOWLEDGE TYPES
// ═══════════════════════════════════════════════════════

export interface LotteryRules {
  id: string;
  name: string;
  totalNumbers: number;
  /** Dezenas marcadas na aposta simples (ex.: Lotomania 50, Timemania 10). */
  pick: number;
  /** Dezenas sorteadas por sorteio (ex.: Lotomania 20, Timemania 7).
   *  Diferente de `pick` quando aposta ≠ sorteio — expectedHits usa este. */
  drawPick: number;
  /** Sorteios independentes por concurso (Dupla Sena: 2; demais: 1). */
  drawsPerContest?: number;
  /** Menor valor do universo (Lotomania/Super Sete: 0; demais: 1). */
  universeMin?: number;
  /** Super Sete: 7 colunas independentes 0–9, com repetição entre colunas. */
  positionalColumns?: boolean;
  minBet: number;
  maxBet: number;
  ticketPrice: number;
  drawDays: string[];
  hasGrid: boolean;
  gridRows: number;
  gridCols: number;
  prizeTiers: { hits: number; description: string }[];
  odds: Record<number, number>;
  idealSumRange: [number, number];
  idealParityRange: [number, number]; // even numbers
  idealFrameRange?: [number, number];
  avgRepeatFromPrevious: [number, number];
  maxRecommendedSequence: number;

  // ──────────────────────────────────────────────────────
  // Campos opcionais adicionados na Fase 3 (aprendizado das IAs).
  // Todos opcionais → zero impacto em consumidores existentes.
  // ──────────────────────────────────────────────────────

  /** Documento oficial que rege a modalidade (Caixa/portaria SEAE). */
  officialRegulation?: string;
  /** Hora do sorteio (fuso Brasília). */
  drawTimeBrasilia?: string;
  /** Prêmio mínimo garantido para a faixa principal (BRL, quando aplicável). */
  minGuaranteedPrize?: number;
  /** Percentual da arrecadação destinado a prêmios. */
  prizePoolPercent?: number;

  /** Números-bônus extras à dezena principal (trevos, mês, time do coração). */
  bonusPool?: {
    name: string;                 // ex: "Trevos", "Mês da Sorte", "Time do Coração"
    range: [number, number];      // faixa numérica ou identificadores
    pickCount: number;            // quantos escolher por jogo
    ticketExtraCost?: number;     // custo adicional por bônus, se houver
    note?: string;
  };

  /** Regras específicas da modalidade em texto curto, para explicabilidade da IA. */
  specialRules?: string[];

  /** Vieses estatísticos historicamente observados na modalidade. */
  knownBiases?: {
    /** Dezenas historicamente mais frequentes (top 5-10, ordem decrescente). */
    hotNumbers?: number[];
    /** Dezenas historicamente menos frequentes. */
    coldNumbers?: number[];
    /** Faixa/década mais premiada (ex: "51-60" na Mega). */
    hotDecade?: string;
    /** Soma média empírica dos sorteios. */
    avgSum?: number;
    /** Distribuição típica de pares (média histórica). */
    avgEvens?: number;
    /** Frequência histórica de sorteios sem nenhum número consecutivo. */
    noConsecutiveRate?: number;
    /** Nota textual sobre vieses observados (para explicabilidade). */
    notes?: string[];
  };

  /** Erros comuns de apostador iniciante que a IA deve evitar. */
  commonPitfalls?: string[];

  /** Estratégias recomendadas para esta modalidade específica. */
  recommendedStrategies?: string[];
}
