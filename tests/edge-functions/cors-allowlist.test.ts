import { describe, it, expect, beforeEach, afterEach } from "vitest";
// Importa o código REAL de `_shared/cors.ts`. Se a regra de CORS mudar, este
// teste quebra — que é o ponto.
import { allowedOrigins, corsFor } from "../../supabase/functions/_shared/cors.ts";

/**
 * CONTRATO TESTADO
 * 1. Sem `ALLOWED_ORIGINS`, devolve `*` — byte-idêntico ao comportamento que as
 *    21 Edge Functions tinham antes da centralização. Publicar este código sem
 *    configurar nada NÃO pode mudar produção; é o que permite o deploy seguro.
 * 2. Com `ALLOWED_ORIGINS` definido, o modo restrito liga: só origens da lista
 *    recebem `Access-Control-Allow-Origin`, ecoado (nunca fixo), para que
 *    produção + preview do Lovable + localhost convivam na mesma lista.
 * 3. Origem fora da lista, ou requisição sem `Origin` (servidor-a-servidor),
 *    recebe os headers SEM ACAO — o navegador bloqueia a leitura.
 */

/** Forma mínima do objeto `Deno` que o módulo consome. */
interface DenoEnvStub {
  env: { get: (key: string) => string | undefined };
}
const globalWithDeno = globalThis as unknown as { Deno?: DenoEnvStub };

function stubDenoEnv(env: Record<string, string | undefined>) {
  globalWithDeno.Deno = { env: { get: (key: string) => env[key] } };
}

/** `Request` real com `Origin`, para exercitar a leitura de header de verdade. */
function reqWithOrigin(origin?: string): Request {
  return new Request("https://exemplo.test/funcao", {
    method: "POST",
    headers: origin === undefined ? {} : { Origin: origin },
  });
}

const ACAO = "Access-Control-Allow-Origin";

describe("corsFor — sem ALLOWED_ORIGINS (modo aberto, compatível)", () => {
  beforeEach(() => stubDenoEnv({}));
  afterEach(() => {
    delete globalWithDeno.Deno;
  });

  it("devolve `*` quando a variável não existe", () => {
    expect(corsFor(reqWithOrigin("https://qualquer.com"))[ACAO]).toBe("*");
  });

  it("devolve `*` quando a variável está vazia", () => {
    stubDenoEnv({ ALLOWED_ORIGINS: "" });
    expect(corsFor(reqWithOrigin("https://qualquer.com"))[ACAO]).toBe("*");
  });

  it("devolve `*` quando a variável só tem espaços e vírgulas", () => {
    stubDenoEnv({ ALLOWED_ORIGINS: "  , ,  " });
    expect(corsFor(reqWithOrigin("https://qualquer.com"))[ACAO]).toBe("*");
  });

  it("devolve `*` mesmo sem Origin (servidor-a-servidor)", () => {
    expect(corsFor(null)[ACAO]).toBe("*");
  });

  it("não muda o resultado em função da origem da requisição", () => {
    const a = corsFor(reqWithOrigin("https://a.com"))[ACAO];
    const b = corsFor(reqWithOrigin("https://b.com"))[ACAO];
    expect(a).toBe("*");
    expect(b).toBe("*");
  });
});

describe("corsFor — com ALLOWED_ORIGINS (modo restrito)", () => {
  const PROD = "https://titanloterias.lovable.app";
  const PREVIEW = "https://preview-abc.titan.lovable.app";
  const LOCAL = "http://localhost:8080";

  beforeEach(() => stubDenoEnv({ ALLOWED_ORIGINS: `${PROD}, ${PREVIEW} ,${LOCAL}/` }));
  afterEach(() => {
    delete globalWithDeno.Deno;
  });

  it("ecoa a origem autorizada em vez de fixar um valor", () => {
    expect(corsFor(reqWithOrigin(PROD))[ACAO]).toBe(PROD);
  });

  it("autoriza todas as origens da lista, não só a primeira", () => {
    expect(corsFor(reqWithOrigin(PREVIEW))[ACAO]).toBe(PREVIEW);
    expect(corsFor(reqWithOrigin(LOCAL))[ACAO]).toBe(LOCAL);
  });

  it("tolera espaço extra e barra final na configuração", () => {
    expect(corsFor(reqWithOrigin(LOCAL))[ACAO]).toBe(LOCAL);
    expect(allowedOrigins()).toEqual([PROD, PREVIEW, LOCAL]);
  });

  it("omite o ACAO para origem fora da lista", () => {
    const headers = corsFor(reqWithOrigin("https://site-malicioso.com"));
    expect(headers[ACAO]).toBeUndefined();
  });

  it("omite o ACAO quando a requisição não tem Origin (servidor-a-servidor)", () => {
    expect(corsFor(null)[ACAO]).toBeUndefined();
    expect(corsFor(reqWithOrigin())[ACAO]).toBeUndefined();
  });

  it("não casa por prefixo nem por sufixo (evita `app.com.evil.com`)", () => {
    expect(corsFor(reqWithOrigin(`${PROD}.evil.com`))[ACAO]).toBeUndefined();
    expect(corsFor(reqWithOrigin("https://evil.com/titanloterias.lovable.app"))[ACAO])
      .toBeUndefined();
  });

  it("sempre devolve `Vary: Origin` para não envenenar cache compartilhado", () => {
    expect(corsFor(reqWithOrigin(PROD)).Vary).toBe("Origin");
    expect(corsFor(reqWithOrigin("https://site-malicioso.com")).Vary).toBe("Origin");
  });

  it("mantém Allow-Methods e Content-Type do cliente Supabase", () => {
    const headers = corsFor(reqWithOrigin(PROD));
    expect(headers["Access-Control-Allow-Methods"]).toContain("POST");
    expect(headers["Access-Control-Allow-Headers"]).toContain("apikey");
    expect(headers["Access-Control-Allow-Headers"]).toContain("authorization");
    expect(headers["Access-Control-Allow-Headers"]).toContain("content-type");
  });
});

describe("corsFor — allowHeaders por função", () => {
  beforeEach(() => stubDenoEnv({}));
  afterEach(() => {
    delete globalWithDeno.Deno;
  });

  it("respeita a lista de headers específica da função", () => {
    // `stripe-webhook` precisa de `stripe-signature`; `x-service-key` é o
    // header do CRON_SECRET. Nenhum dos dois pode vazar para as outras funções
    // nem ser perdido na centralização.
    const stripe = corsFor(null, "authorization, content-type, stripe-signature");
    expect(stripe["Access-Control-Allow-Headers"]).toContain("stripe-signature");

    const cron = corsFor(null, "authorization, x-service-key");
    expect(cron["Access-Control-Allow-Headers"]).toContain("x-service-key");
  });
});

describe("allowedOrigins — leitura da configuração", () => {
  afterEach(() => {
    delete globalWithDeno.Deno;
  });

  it("devolve lista vazia quando não configurado", () => {
    stubDenoEnv({});
    expect(allowedOrigins()).toEqual([]);
  });

  it("ignora `APP_ORIGIN` de propósito", () => {
    // `APP_ORIGIN` já é usada pelo checkout em produção. Se ela ligasse o modo
    // restrito, publicar esta mudança restringiria o CORS sem ninguém pedir.
    stubDenoEnv({ APP_ORIGIN: "https://titanloterias.lovable.app" });
    expect(allowedOrigins()).toEqual([]);
    expect(corsFor(reqWithOrigin("https://qualquer.com"))[ACAO]).toBe("*");
  });

  it("preserva a porta da origem (localhost:8080 ≠ localhost:3000)", () => {
    stubDenoEnv({ ALLOWED_ORIGINS: "http://localhost:8080" });
    expect(corsFor(reqWithOrigin("http://localhost:8080"))[ACAO]).toBe("http://localhost:8080");
    expect(corsFor(reqWithOrigin("http://localhost:3000"))[ACAO]).toBeUndefined();
  });
});
