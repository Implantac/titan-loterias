/**
 * Contabilidade de entrega dos alertas.
 *
 * MOTIVO (bug real já corrigido, que estes testes agora protegem)
 * `send-push` responde HTTP 200 mesmo quando NÃO entregou nada — por exemplo
 * quando o usuário não tem inscrição de push. A versão antiga do `alerts-scan`
 * tratava qualquer 200 como sucesso e então avançava o cursor `last_concurso`,
 * marcando o sorteio como "já notificado": o usuário nunca recebia aquele
 * alerta, nem depois de ativar o push.
 *
 * Extraído de `alerts-scan/index.ts` para poder ser testado por comportamento
 * em vez de por leitura do código-fonte.
 */

/** A resposta do `send-push` conta como entrega apenas com `sent > 0`. */
export function isPushDelivered(httpOk: boolean, payload: unknown): boolean {
  if (!httpOk) return false;
  const sent = (payload as { sent?: unknown } | null | undefined)?.sent;
  return typeof sent === "number" && sent > 0;
}

/**
 * O cursor só avança quando TODOS os alertas do sorteio foram entregues.
 *
 * Lista vazia devolve `true`: não havia nada a entregar, então não há entrega
 * falha a proteger — comportamento preservado do código original.
 */
export function shouldAdvanceCursor(deliveries: readonly boolean[]): boolean {
  return deliveries.every(Boolean);
}
