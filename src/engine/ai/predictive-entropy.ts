import { NumberStats } from "@/engine/stats/statistics";
import { DrawResult } from "@/data/lotteries";

/**
 * Motor de Entropia Preditiva (Predictive Entropy)
 * Analisa a desordem estatística e sinaliza quebras de tendência.
 */
export function calculatePredictiveEntropy(stats: NumberStats[], draws: DrawResult[]): {
  entropy: number;
  stability: number;
  recommendation: string;
  chaosLevel: "LOW" | "MODERATE" | "HIGH" | "EXTREME";
  signalStrength: number;
} {
  if (draws.length < 10) return { entropy: 0, stability: 100, recommendation: "Dados insuficientes", chaosLevel: "LOW", signalStrength: 0 };

  // Cálculo simplificado de entropia baseado na variação de somas recentes
  const recentSams = draws.slice(0, 10).map(d => d.numbers.reduce((a, b) => a + b, 0));
  const avgSum = recentSams.reduce((a, b) => a + b, 0) / 10;
  const variance = recentSams.reduce((a, b) => a + Math.pow(b - avgSum, 2), 0) / 10;
  
  const entropy = Math.min(100, Math.sqrt(variance) * 2);
  const stability = 100 - entropy;

  let recommendation = "Recorte recente próximo do esperado para um sorteio aleatório. Nenhum critério de montagem muda a probabilidade.";
  if (entropy > 60) {
    recommendation = "Recorte recente mais disperso que o usual. Isso descreve o passado e não indica jogo melhor; mantenha o teto de gasto.";
  } else if (entropy > 40) {
    recommendation = "Recorte recente intermediário entre dezenas frequentes e atrasadas. Sem leitura preditiva: cada sorteio é independente.";
  }

  const chaosLevel = entropy > 80 ? "EXTREME" : entropy > 60 ? "HIGH" : entropy > 40 ? "MODERATE" : "LOW";
  const signalStrength = Math.max(0, 100 - (entropy / 2));

  return { entropy, stability, recommendation, chaosLevel, signalStrength };
}
