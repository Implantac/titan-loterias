/**
 * CORS centralizado para as Edge Functions.
 *
 * MOTIVO
 * Cada função declarava seu próprio objeto `corsHeaders` com
 * `Access-Control-Allow-Origin: *` — eram 21 cópias, e uma correção em uma não
 * chegava às outras. Com `*`, QUALQUER site pode acionar, a partir do navegador
 * de um usuário logado, os endpoints pagos de IA; e qualquer XSS em qualquer
 * lugar do app pode ler as respostas.
 *
 * COMO FUNCIONA
 * - `ALLOWED_ORIGINS` (lista separada por vírgula) é a chave que liga o modo
 *   restrito. Se ele NÃO estiver definido, devolvemos `*`, que é exatamente o
 *   comportamento anterior — ativar esta versão não muda nada em produção.
 * - Com `ALLOWED_ORIGINS` definido, ecoa o `Origin` da requisição apenas quando
 *   ele está na lista e adiciona `Vary: Origin`. Origem fora da lista recebe a
 *   resposta SEM `Access-Control-Allow-Origin`, e o navegador bloqueia.
 *
 * POR QUE ECOAR EM VEZ DE FIXAR UMA ORIGEM
 * `Access-Control-Allow-Origin` aceita um único valor. Se fixássemos só a origem
 * de produção, os previews do Lovable (outra origem) quebrariam. Ecoar permite
 * listar produção + preview + localhost ao mesmo tempo.
 *
 * IMPORTANTE
 * `APP_ORIGIN` NÃO entra aqui de propósito: ela já é usada pelo checkout
 * (`_shared/billing.ts`) e pode estar configurada em produção. Se ela valesse
 * para CORS, publicar esta mudança passaria a restringir o CORS sem ninguém
 * pedir. Só `ALLOWED_ORIGINS` liga o modo restrito.
 */

const BASE_ALLOW_HEADERS = "authorization, x-client-info, apikey, content-type";

/** Origens autorizadas explicitamente. Vazio = modo aberto (comportamento antigo). */
export function allowedOrigins(): string[] {
  return (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

/**
 * Headers de CORS para uma resposta.
 *
 * @param req          requisição de entrada (para ler `Origin`); `null` em
 *                     chamadas servidor-a-servidor, onde CORS não se aplica.
 * @param allowHeaders valor de `Access-Control-Allow-Headers` daquela função.
 */
export function corsFor(
  req: Request | null,
  allowHeaders: string = BASE_ALLOW_HEADERS,
): Record<string, string> {
  const base: Record<string, string> = {
    "Access-Control-Allow-Headers": allowHeaders,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };

  const allow = allowedOrigins();

  // Sem configuração: comportamento anterior, inalterado.
  if (allow.length === 0) {
    return { "Access-Control-Allow-Origin": "*", ...base };
  }

  const origin = (req?.headers.get("origin") ?? "").replace(/\/$/, "");
  if (origin && allow.includes(origin)) {
    return { "Access-Control-Allow-Origin": origin, ...base };
  }

  // Origem não autorizada (ou requisição sem Origin): sem ACAO → o navegador
  // bloqueia a leitura da resposta. Não é erro de servidor; não logamos para
  // não permitir inundar o log com origens aleatórias.
  return base;
}
