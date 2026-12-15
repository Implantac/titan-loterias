import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * INVARIANTES DE TEXTO DO CADASTRO
 *
 * A parte de política (aprovação por IP suspensa) é testada por comportamento em
 * `tests/edge-functions/product-policy.test.tsx`. O que sobra aqui é a tela de
 * cadastro, e a verificação é textual por um motivo concreto: `SignupPage` só
 * renderiza com sessão, provedor de autenticação e cliente Supabase ativos —
 * um teste de render exigiria dublar todo o fluxo de cadastro para checar duas
 * propriedades que são, na prática, "esta chamada não existe" e "este erro é
 * tratado". Se um dia houver um harness de cadastro, este arquivo pode ser
 * substituído por um teste de interação.
 */

const signup = readFileSync(resolve(process.cwd(), "src/pages/SignupPage.tsx"), "utf8");

describe("cadastro", () => {
  it("não pede aprovação por IP ao endpoint suspenso", () => {
    // Enquanto a política de IP estiver suspensa, a tela não pode depender dela:
    // se dependesse, o cadastro ficaria bloqueado esperando uma resposta que a
    // função não dá mais.
    expect(signup).not.toContain('functions.invoke("signup-guard"');
  });

  it("trata a falha de verificação do telefone em vez de seguir em silêncio", () => {
    expect(signup).toContain("if (phoneError)");
  });
});
