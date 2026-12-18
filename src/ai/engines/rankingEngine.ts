/**
 * Native AI — Ranking Engine
 * Multi-dimensional scoring for lottery games
 */

import { NumberStats } from "@/engine/stats/statistics";
import { DrawResult } from "@/data/lotteries";
import { computePatternProfile } from "./patternEngine";
import { getLotteryRules } from "../knowledge/lotteriesKnowledge";
import { AI_CONFIG } from "../core/aiConfig";
import type { ScoredGame, GameScores, RiskProfile, ScoreComponent } from "../core/aiTypes";

export function scoreGame(
  numbers: number[],
  lotteryId: string,
  stats: NumberStats[],
  draws: DrawResult[],
  riskProfile: RiskProfile = "balanced"
): ScoredGame {
  const rules = getLotteryRules(lotteryId);
  if (rules.positionalColumns) {
    // Super Sete: colunas independentes 0–9 com repetição. Score estrutural
    // de pool não se aplica; total neutro e explicado, sem fingir análise.
    const scores = { statistical: 50, structural: 50, coverage: 50, diversity: 50, strategyFit: 50, probability: 50 };
    return {
      numbers: [...numbers],
      scores,
      totalScore: 50,
      scoreBreakdown: [{ name: "Colunas independentes (sem score estrutural aplicável)", points: 50 }],
      grade: "C",
      explanation: ["Super Sete: 7 colunas independentes 0–9, com repetição entre colunas. Score neutro — não é probabilidade."],
    };
  }
  const sorted = [...numbers].sort((a, b) => a - b);
  const prevDraw = draws.length > 0 ? draws[0].numbers : undefined;
  const pattern = computePatternProfile(sorted, lotteryId, prevDraw);
  const riskConfig = AI_CONFIG.riskProfiles[riskProfile];

  // Statistical score: based on frequency alignment
  const selectedStats = sorted.map(n => stats.find(s => s.number === n)).filter(Boolean) as NumberStats[];
  const hotCount = selectedStats.filter(s => s.status === "hot").length;
  const coldCount = selectedStats.filter(s => s.status === "cold").length;
  const idealHot = Math.round(rules.pick * riskConfig.hotBias);
  const idealCold = Math.round(rules.pick * riskConfig.coldBias);
  const statScore = Math.max(0, 100 - Math.abs(hotCount - idealHot) * 8 - Math.abs(coldCount - idealCold) * 5);

  // Structural score: pattern profile
  const structScore = Math.round(pattern.overallScore * 100);

  // Coverage score: lift observado vs esperado nos últimos 30 sorteios,
  // com SHRINKAGE BAYESIANO (prior uniforme = 1.0) para evitar ruído com poucas amostras.
  const recent = draws.slice(0, 30);
  const gameSet = new Set(sorted);
  let totalHits = 0;
  for (const d of recent) {
    totalHits += d.numbers.filter(n => gameSet.has(n)).length;
  }
  const avgHits = recent.length > 0 ? totalHits / recent.length : 0;
  const expectedHits = (rules.drawPick * sorted.length) / rules.totalNumbers;
  const rawLift = expectedHits > 0 ? avgHits / expectedHits : 1;
  // Shrinkage: confiança = n/(n+k), k=15 (peso do prior uniforme)
  const conf = recent.length / (recent.length + 15);
  const lift = rawLift * conf + 1 * (1 - conf);
  // Bônus extra para jogos que acertaram ≥ pick*0.6 em algum sorteio recente (hit raro)
  const hitThreshold = Math.ceil(rules.drawPick * 0.6);
  const rareHits = recent.filter(d => d.numbers.filter(n => gameSet.has(n)).length >= hitThreshold).length;
  const rareBoost = Math.min(15, rareHits * 5);
  const coverageScore = Math.max(0, Math.min(100, Math.round(50 + (lift - 1) * 100 + rareBoost)));

  // Diversity score: how different from average
  const avgFreq = selectedStats.reduce((s, st) => s + st.frequency, 0) / selectedStats.length;
  const freqVariance = selectedStats.reduce((s, st) => s + (st.frequency - avgFreq) ** 2, 0) / selectedStats.length;
  const diversityScore = selectedStats.length
    ? Math.min(100, Math.round(Math.sqrt(freqVariance) * riskConfig.diversityWeight * 5))
    : 0;

  // Strategy fit — agora inclui repeatScore (alinhamento histórico) e decadeBalance (variedade).
  const strategyFit = Math.round(
    pattern.parityBalance * 15 +
    pattern.sumProximity * 18 +
    pattern.sequencePenalty * riskConfig.sequencePenalty * 12 +
    pattern.dispersalScore * 12 +
    pattern.repeatScore * 10 +
    pattern.decadeBalance * 8 +
    (statScore / 100) * 25
  );

  // Probability score — inclui equilíbrio par/ímpar, soma, dispersão e décadas.
  const probScore = Math.round(
    pattern.sumProximity * 25 +
    pattern.parityBalance * 25 +
    pattern.dispersalScore * 25 +
    pattern.decadeBalance * 25
  );

  const w = AI_CONFIG.scoringWeights;
  const totalScore = Math.round(
    statScore * w.statistical +
    structScore * w.structural +
    coverageScore * w.coverage +
    diversityScore * w.diversity +
    strategyFit * w.strategyFit +
    probScore * w.probability
  );

  const scoreBreakdown: ScoreComponent[] = [
    { name: "Estatístico (frequência)", points: statScore * w.statistical },
    { name: "Estrutural (padrão)", points: structScore * w.structural },
    { name: "Cobertura histórica", points: coverageScore * w.coverage },
    { name: "Diversidade", points: diversityScore * w.diversity },
    { name: "Aderência à estratégia", points: strategyFit * w.strategyFit },
    { name: "Equilíbrio estrutural", points: probScore * w.probability },
  ];
  // Resíduo de arredondamento explicitado no último componente: a soma do
  // breakdown é exatamente o total exibido.
  const residual = totalScore - scoreBreakdown.reduce((a, c) => a + c.points, 0);
  scoreBreakdown[scoreBreakdown.length - 1].points += residual;

  const grade = totalScore >= 85 ? "S" : totalScore >= 70 ? "A" : totalScore >= 55 ? "B" :
    totalScore >= 40 ? "C" : totalScore >= 25 ? "D" : "F";

  const explanation = buildExplanation(sorted, lotteryId, pattern, { statistical: statScore, structural: structScore, coverage: coverageScore, diversity: diversityScore, strategyFit, probability: probScore }, totalScore, grade);

  return {
    numbers: sorted,
    scores: { statistical: statScore, structural: structScore, coverage: coverageScore, diversity: diversityScore, strategyFit, probability: probScore },
    totalScore,
    scoreBreakdown,
    grade,
    explanation,
  };
}

function buildExplanation(
  numbers: number[],
  lotteryId: string,
  pattern: ReturnType<typeof computePatternProfile>,
  scores: GameScores,
  total: number,
  grade: string
): string[] {
  const lines: string[] = [];
  lines.push(`Score geral: ${total}/100 (${grade})`);

  if (scores.statistical >= 70) lines.push("✅ Boa aderência ao perfil de frequência selecionado");
  else lines.push("⚠️ Frequência dos números diverge do perfil ideal");

  if (pattern.parityBalance >= 0.8) lines.push("✅ Equilíbrio par/ímpar dentro da faixa ideal");
  else lines.push("⚠️ Distribuição par/ímpar fora da faixa histórica");

  if (pattern.sumProximity >= 0.8) lines.push("✅ Soma dentro da faixa histórica");
  else lines.push("⚠️ Soma distante da média histórica");

  if (pattern.sequencePenalty >= 0.8) lines.push("✅ Sem sequências longas");
  else lines.push("⚠️ Sequências consecutivas acima do recomendado");

  if (pattern.dispersalScore >= 0.7) lines.push("✅ Boa dispersão numérica");
  else lines.push("⚠️ Números concentrados em uma faixa");

  if (pattern.decadeBalance >= 0.7) lines.push("✅ Variedade adequada entre as dezenas");
  else lines.push("⚠️ Dezenas concentradas em poucas décadas");

  if (pattern.repeatScore >= 0.7) lines.push("✅ Repetição vs sorteio anterior dentro da faixa histórica");

  if (lotteryId === "lotofacil" && pattern.frameCenterBalance >= 0.8)
    lines.push("✅ Equilíbrio moldura/centro adequado");

  return lines;
}

/** Rank multiple games and return sorted by score */
export function rankGames(
  games: number[][],
  lotteryId: string,
  stats: NumberStats[],
  draws: DrawResult[],
  riskProfile: RiskProfile = "balanced"
): ScoredGame[] {
  return games
    .map(g => scoreGame(g, lotteryId, stats, draws, riskProfile))
    .sort((a, b) => b.totalScore - a.totalScore);
}

export function gradeForScore(total: number): ScoredGame["grade"] {
  return total >= 85 ? "S" : total >= 70 ? "A" : total >= 55 ? "B" :
    total >= 40 ? "C" : total >= 25 ? "D" : "F";
}

/**
 * Aplica um bônus/penalidade ao total registrando no breakdown o delta
 * realmente aplicado (após clamp 0–100 e arredondamento). Nenhum ajuste
 * entra no score sem componente nomeado — era a divergência de +27 a +43
 * pontos não explicados.
 */
export function applyScoreBonus(game: ScoredGame, name: string, rawDelta: number): void {
  if (!Number.isFinite(rawDelta) || rawDelta === 0) return;
  const next = Math.max(0, Math.min(100, Math.round(game.totalScore + rawDelta)));
  const applied = next - game.totalScore;
  game.totalScore = next;
  game.grade = gradeForScore(next);
  game.scoreBreakdown.push({ name, points: applied });
}
