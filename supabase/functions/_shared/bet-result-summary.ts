import { countSavedGameMatches } from "./result-comparison.ts";

/**
 * Agregação da conferência de jogos salvos contra um sorteio.
 *
 * MOTIVO DE EXISTIR
 * 1. Poder testar por COMPORTAMENTO a garantia de que o verificador não deriva
 *    despesa, prêmio ou ROI — o agrupamento devolve apenas contagem de acertos,
 *    nunca valor monetário. Jogos salvos não comprovam aposta nem prêmio.
 * 2. BUG CORRIGIDO AQUI: no código original `validCount` era declarado e
 *    devolvido como `checked`, mas nunca incrementado — o relatório dizia
 *    `checked: 0` mesmo tendo conferido centenas de jogos. Os testes antigos
 *    liam o arquivo como texto e não notavam.
 */

export interface SavedBetRow {
  id: string;
  user_id: string;
  numbers: unknown;
  label?: string | null;
}

export interface BetHitSummary {
  /** Maior número de acertos em um único jogo do usuário. */
  best: number;
  /** Quantos jogos do usuário atingiram o mínimo de alerta. */
  totalWinners: number;
  /** Quantos jogos válidos o usuário tem neste sorteio. */
  games: number;
  /** Rótulo do melhor jogo, quando o usuário deu um nome a ele. */
  bestLabel?: string;
  betIds: string[];
}

export interface BetResultSummary {
  /** Jogos efetivamente comparados (formato válido). */
  validCount: number;
  byUser: Map<string, BetHitSummary>;
}

export function aggregateBetResults(
  lotteryId: string,
  bets: readonly SavedBetRow[],
  drawNumbers: unknown,
  alertMin: number,
): BetResultSummary {
  const byUser = new Map<string, BetHitSummary>();
  let validCount = 0;

  for (const bet of bets) {
    // Modalidade não comparável como conjunto de dezenas: ignorado.
    const hits = countSavedGameMatches(lotteryId, bet.numbers, drawNumbers);
    if (hits === null) continue;

    validCount++;

    const entry = byUser.get(bet.user_id) ?? {
      best: 0,
      totalWinners: 0,
      games: 0,
      betIds: [] as string[],
    };

    entry.games += 1;
    entry.betIds.push(bet.id);

    if (hits > entry.best) {
      entry.best = hits;
      entry.bestLabel = bet.label || undefined;
    }

    if (hits >= alertMin) entry.totalWinners += 1;

    byUser.set(bet.user_id, entry);
  }

  return { validCount, byUser };
}
