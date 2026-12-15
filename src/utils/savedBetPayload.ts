import type { LotteryConfig } from "@/data/lotteries";
import { isValidSimpleBolaoGame } from "@/utils/bolaoGameValidation";

/**
 * Monta o payload de `saved_bets` — ou recusa.
 *
 * PROPRIEDADE PROTEGIDA
 * A validação do formato acontece ANTES de qualquer escrita: modalidades com
 * campos posicionais (Super Sete) ou com dezenas 00..99 e 50 marcações
 * (Lotomania) não cabem em `numbers: number[]`, e gravar um jogo incompleto
 * produz um registro que nunca poderá ser conferido.
 *
 * Separar a montagem do payload da escrita permite testar a recusa por
 * comportamento, em vez de comparar posições de string no arquivo do hook.
 */

export const UNSUPPORTED_FORMAT_MESSAGE =
  "Formato de jogo simples não suportado para salvar nesta modalidade. Use o planejador específico quando disponível.";

export interface SavedBetInput {
  numbers?: unknown;
  strategy?: string | null;
  score?: number | null;
  grade?: string | null;
  label?: string | null;
}

export interface SavedBetPayloadRow {
  user_id: string;
  lottery_id: string;
  numbers: number[];
  strategy: string | null;
  score: number | null;
  grade: string | null;
  label: string | null;
}

export type BuildSavedBetResult =
  | { ok: true; payload: SavedBetPayloadRow }
  | { ok: false; reason: string };

export function buildSavedBetPayload(
  bet: SavedBetInput | null | undefined,
  lottery: LotteryConfig | undefined,
  userId: string,
): BuildSavedBetResult {
  if (!lottery || !isValidSimpleBolaoGame(bet?.numbers, lottery)) {
    return { ok: false, reason: UNSUPPORTED_FORMAT_MESSAGE };
  }

  return {
    ok: true,
    payload: {
      user_id: userId,
      lottery_id: lottery.id,
      numbers: bet.numbers,
      strategy: bet.strategy || null,
      score: bet.score ?? null,
      grade: bet.grade || null,
      label: bet.label || null,
    },
  };
}
