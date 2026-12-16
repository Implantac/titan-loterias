import { describe, expect, it } from "vitest";
import { mapAuthError } from "./authErrors";

describe("mapAuthError", () => {
  it("traduz o erro comum de login para português acionável", () => {
    expect(mapAuthError("Invalid login credentials")).toBe("E-mail ou senha inválidos.");
  });

  it("não vaza vocabulário interno do provedor em mensagens desconhecidas", () => {
    const texto = mapAuthError("some internal provider error 500");
    expect(texto).not.toMatch(/500|internal/i);
    expect(texto).toContain("suporte");
  });

  it("trata mensagem vazia ou ausente sem quebrar", () => {
    expect(mapAuthError(undefined)).toContain("Não foi possível");
    expect(mapAuthError("")).toContain("Não foi possível");
  });
});
