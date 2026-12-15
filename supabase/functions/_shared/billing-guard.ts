/**
 * Guardas do faturamento: idempotência do webhook e confirmação de escrita.
 *
 * MOTIVO DE EXISTIR
 * Duas falhas graves eram invisíveis aos testes antigos, que só liam o texto do
 * `stripe-webhook`:
 *
 * 1. RECONHECER SEM TRILHA. O Stripe reenvia eventos. Se o registro de eventos
 *    (`webhook_events`) estiver indisponível, responder 200 faz o Stripe
 *    considerar entregue e o pagamento ser processado sem auditoria. A regra é:
 *    sem ledger confiável, NÃO reconheça nada — devolva 500 e deixe o Stripe
 *    tentar de novo.
 * 2. CONFIRMAR SEM GRAVAR. `update`/`insert` no Supabase devolvem erro em vez de
 *    lançar. Ignorar esse erro fazia a função responder sucesso com o plano
 *    antigo ainda no banco.
 *
 * Não lê `Deno.env` nem importa outros módulos: dá para testar por comportamento.
 */

export interface LedgerLookup {
  /** Linha existente para o `event_id`, quando houver. */
  data: { id?: unknown } | null;
  /** Erro da consulta ao ledger. */
  error: unknown;
}

export type EventDecision =
  /** Já processado: responda 200 sem reprocessar. */
  | { kind: "skip-duplicate" }
  /** Ledger respondeu e não havia o evento: pode processar. */
  | { kind: "process" }
  /** Ledger indisponível: responda 500 para o Stripe reenviar. */
  | { kind: "ledger-unavailable" };

export function eventDecision(lookup: LedgerLookup): EventDecision {
  if (lookup.error) return { kind: "ledger-unavailable" };
  if (lookup.data) return { kind: "skip-duplicate" };
  return { kind: "process" };
}

/**
 * `23505` = violação de unicidade, esperada quando duas entregas do mesmo evento
 * chegam juntas: a primeira já gravou. Qualquer outro erro deve derrubar o
 * processamento, porque a trilha de auditoria não foi registrada.
 */
export function shouldFailOnRecordError(error: { code?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code !== "23505";
}

/**
 * Executa uma escrita e lança se ela falhou.
 *
 * Use quando a resposta da função afirma um novo estado (plano atualizado,
 * vínculo gravado): devolver sucesso sem gravar é pior que devolver erro.
 */
export async function persistOrThrow(
  write: () => Promise<{ error: unknown }>,
  message: string,
): Promise<void> {
  const { error } = await write();
  if (error) throw new Error(message);
}
