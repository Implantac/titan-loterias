import { describe, it, expect, beforeEach, afterEach } from "vitest";
// Importa o código REAL da Edge Function (TS puro, sem APIs do Deno além de
// `Deno.env.get`, que é substituído no teste). Se a regra de autorização mudar,
// este teste quebra — que é o ponto.
import {
  isServiceRequest,
  serviceCallKey,
  timingSafeEqual,
} from "../../supabase/functions/_shared/service-auth.ts";

const SERVICE_ROLE = "service-role-key-de-teste";
const CRON = "cron-secret-de-teste";

/** Forma mínima do objeto `Deno` que o módulo consome. */
interface DenoEnvStub {
  env: { get: (key: string) => string | undefined };
}
const globalWithDeno = globalThis as unknown as { Deno?: DenoEnvStub };

/** `Deno.env.get` falso, controlado por teste. */
function stubDenoEnv(env: Record<string, string | undefined>) {
  globalWithDeno.Deno = {
    env: {
      get: (key: string) => env[key],
    },
  };
}

function requestWithKey(key?: string): Request {
  return new Request("https://exemplo.test/funcao", {
    method: "POST",
    headers: key ? { "x-service-key": key } : {},
  });
}

const originalDeno = globalWithDeno.Deno;

afterEach(() => {
  globalWithDeno.Deno = originalDeno;
});

describe("timingSafeEqual", () => {
  it("compara corretamente, inclusive comprimentos diferentes", () => {
    expect(timingSafeEqual("abc", "abc")).toBe(true);
    expect(timingSafeEqual("abc", "abd")).toBe(false);
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
    expect(timingSafeEqual("abcd", "abc")).toBe(false);
    expect(timingSafeEqual("", "")).toBe(true);
    expect(timingSafeEqual("", "x")).toBe(false);
  });

  it("não confunde prefixo com igualdade", () => {
    expect(timingSafeEqual("segredo", "segredo-maior")).toBe(false);
  });
});

describe("isServiceRequest", () => {
  describe("com CRON_SECRET configurado", () => {
    beforeEach(() => stubDenoEnv({ CRON_SECRET: CRON, SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE }));

    it("aceita o segredo dedicado ao cron", () => {
      expect(isServiceRequest(requestWithKey(CRON))).toBe(true);
    });

    it("continua aceitando a service key como caminho legado", () => {
      expect(isServiceRequest(requestWithKey(SERVICE_ROLE))).toBe(true);
    });

    it("rejeita valor errado, valor vazio e header ausente", () => {
      expect(isServiceRequest(requestWithKey("outro-valor"))).toBe(false);
      expect(isServiceRequest(requestWithKey(""))).toBe(false);
      expect(isServiceRequest(requestWithKey(undefined))).toBe(false);
    });

    it("rejeita um prefixo do segredo (não é comparação por `startsWith`)", () => {
      expect(isServiceRequest(requestWithKey(CRON.slice(0, 5)))).toBe(false);
    });

    it("as chamadas internas enviam o segredo dedicado, não a service key", () => {
      expect(serviceCallKey()).toBe(CRON);
    });
  });

  describe("sem CRON_SECRET (estado atual da implantação)", () => {
    beforeEach(() => stubDenoEnv({ SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE }));

    it("preserva o comportamento anterior: aceita a service key", () => {
      expect(isServiceRequest(requestWithKey(SERVICE_ROLE))).toBe(true);
    });

    it("continua rejeitando quem não tem a chave", () => {
      expect(isServiceRequest(requestWithKey("errado"))).toBe(false);
      expect(isServiceRequest(requestWithKey(undefined))).toBe(false);
    });

    it("as chamadas internas caem para a service key — nada quebra", () => {
      expect(serviceCallKey()).toBe(SERVICE_ROLE);
    });
  });

  describe("sem nenhum segredo configurado", () => {
    beforeEach(() => stubDenoEnv({}));

    it("falha fechado: nenhuma chave é aceita", () => {
      expect(isServiceRequest(requestWithKey("qualquer"))).toBe(false);
      expect(isServiceRequest(requestWithKey(""))).toBe(false);
      expect(serviceCallKey()).toBe("");
    });
  });
});
