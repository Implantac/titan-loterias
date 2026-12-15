import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

/**
 * Guardas de produto para o aviso pré-sorteio.
 *
 * O portão de serviço do `pre-draw-alert` deixou de comparar
 * `req.headers.get("x-service-key")` inline: agora ele delega para
 * `isServiceRequest()` em `supabase/functions/_shared/service-auth.ts`, que é
 * testado por COMPORTAMENTO em `tests/edge-functions/service-auth.test.ts`.
 *
 * Por isso este arquivo verifica a ligação com o portão compartilhado (em vez de
 * exigir uma string específica de header, que quebrava a cada refactor) e
 * mantém as guardas da decisão de suspender o aviso.
 */
describe("aviso pré-sorteio", () => {
  const edge = readFileSync("supabase/functions/pre-draw-alert/index.ts", "utf8");

  it("delega o portão de serviço para o helper compartilhado (não compara chave inline)", () => {
    expect(edge).toContain('from "../_shared/service-auth.ts"');
    expect(edge).toContain("isServiceRequest(req)");
    // Nunca volta a comparar o header diretamente com a service key.
    expect(edge).not.toMatch(/x-service-key"\s*\)\s*!==/);
    expect(edge).not.toContain("Deno.env.get(\"SUPABASE_SERVICE_ROLE_KEY\")");
  });

  it("continua suspenso: não dispara alerta de horário presumido", () => {
    expect(edge).toContain("notified: 0, suspended: true");
    expect(edge).not.toContain("/functions/v1/send-push");
  });

  it("não oferece ativação de T-2h na interface", () => {
    const ui = readFileSync("src/components/settings/PushNotificationsCard.tsx", "utf8");
    expect(ui).not.toContain('key: "pre_draw"');
    expect(ui).toContain("Avisos T-2h suspensos");
  });
});
