/**
 * Autenticação serviço-a-serviço (cron / fan-out entre funções).
 *
 * PROBLEMA QUE ISTO RESOLVE
 * Antes, cada função comparava o header `x-service-key` diretamente contra
 * `SUPABASE_SERVICE_ROLE_KEY`:
 *
 *   const isServiceCall = serviceKeyHeader === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 *
 * A `service_role` key ignora TODAS as políticas de RLS. Usada como bearer token
 * num header HTTP, ela passa a existir em logs das Edge Functions, em registros
 * do `pg_net`, em qualquer proxy no caminho e na GUC `app.settings.service_role_key`
 * do Postgres. Quem lê qualquer um desses pontos ganha leitura e escrita em todas
 * as tabelas — quando o necessário era apenas disparar uma sincronização.
 *
 * COMO FICA
 * - `CRON_SECRET` é o segredo dedicado. Quando configurado, é ele que vale e é
 *   ele que as chamadas internas enviam.
 * - A `service_role` key continua aceita como caminho LEGADO, para que ativar
 *   esta versão não pare a sincronização. Ao usar o caminho legado com
 *   `CRON_SECRET` já configurado, a função registra um aviso pedindo a migração
 *   do chamador.
 * - A comparação é feita em tempo constante (a comparação com `===` sai no
 *   primeiro byte diferente, o que em teoria permite inferir o segredo).
 *
 * PARA MIGRAR (sem janela de indisponibilidade)
 *   1. `supabase secrets set CRON_SECRET=$(openssl rand -hex 32)`
 *   2. `supabase functions deploy sync-lottery-draws alerts-scan send-push post-sync-notify notify-bet-results pre-draw-alert`
 *   3. Atualize o `pg_cron` para enviar `CRON_SECRET` no header `x-service-key`.
 *   4. Confira `SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 5;`
 *   5. Só então remova o fallback legado deste arquivo.
 */

/** Compara duas strings sem vazar, pelo tempo de execução, quantos bytes coincidem. */
export function timingSafeEqual(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  // Diferença de tamanho já invalida, mas continuamos percorrendo o laço para
  // que o tempo não dependa do comprimento.
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Segredo dedicado ao cron, se configurado. */
export function cronSecret(): string {
  return Deno.env.get("CRON_SECRET") ?? "";
}

/**
 * Valor que as chamadas INTERNAS entre funções devem enviar em `x-service-key`.
 * Prefere o segredo dedicado; cai para a service key enquanto ele não existir.
 */
export function serviceCallKey(): string {
  return cronSecret() || (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
}

/**
 * `true` quando a requisição vem de um chamador confiável (cron ou outra função),
 * e não de um usuário final. Não devolve `Response`: quem decide o status é o
 * handler.
 */
export function isServiceRequest(req: Request): boolean {
  const provided = req.headers.get("x-service-key");
  if (!provided) return false;

  const secret = cronSecret();
  if (secret && timingSafeEqual(provided, secret)) return true;

  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (legacy && timingSafeEqual(provided, legacy)) {
    if (secret) {
      console.warn(
        "[service-auth] x-service-key aceito pela SUPABASE_SERVICE_ROLE_KEY (legado). " +
          "Atualize o chamador para enviar CRON_SECRET e remova o fallback depois.",
      );
    }
    return true;
  }

  return false;
}
