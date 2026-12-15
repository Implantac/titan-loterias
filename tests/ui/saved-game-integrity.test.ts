import { describe, it, expect } from "vitest";
import { LOTTERIES } from "../../src/data/lotteries.ts";
import {
  isValidSimpleBolaoGame,
  allGamesValidForLottery,
} from "../../src/utils/bolaoGameValidation.ts";
import {
  buildSavedBetPayload,
  UNSUPPORTED_FORMAT_MESSAGE,
} from "../../src/utils/savedBetPayload.ts";
import { generatorInstanceKey } from "../../src/utils/generatorInstance.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * Jogo salvo tem de ser um conjunto simples de dezenas, válido para o volante da
 * modalidade. Modalidades com campos posicionais (Super Sete) ou com dezenas
 * 00..99 e 50 marcações (Lotomania) não cabem em `numbers: number[]` — gravar
 * um registro assim cria um jogo que nunca poderá ser conferido.
 *
 * ANTES: o teste comparava a POSIÇÃO das strings no arquivo do hook
 * (`hook.indexOf(valid) < hook.indexOf(insert)`), o que quebrava a cada
 * reformatação e não provava nada sobre a escrita.
 */

const mega = LOTTERIES.find((l) => l.id === "megasena")!;
const lotofacil = LOTTERIES.find((l) => l.id === "lotofacil")!;

describe("validação antes da escrita", () => {
  it("recusa formato incompleto antes de montar o payload", () => {
    const built = buildSavedBetPayload({ numbers: [1, 2] }, mega, "user-1");
    expect(built.ok).toBe(false);
    expect(built.ok === false && built.reason).toBe(UNSUPPORTED_FORMAT_MESSAGE);
  });

  it("recusa modalidade sem volante simples", () => {
    const built = buildSavedBetPayload({ numbers: [1, 2, 3, 4, 5, 6] }, undefined, "user-1");
    expect(built.ok).toBe(false);
  });

  it("recusa dezena fora do volante e dezena repetida", () => {
    expect(buildSavedBetPayload({ numbers: [1, 2, 3, 4, 5, 61] }, mega, "u").ok).toBe(false);
    expect(buildSavedBetPayload({ numbers: [1, 1, 3, 4, 5, 6] }, mega, "u").ok).toBe(false);
  });

  it("monta o payload apenas com jogo válido, vinculado ao usuário autenticado", () => {
    const built = buildSavedBetPayload(
      { numbers: [1, 2, 3, 4, 5, 6], strategy: "Quente", score: 82, label: "meu jogo" },
      mega,
      "user-1",
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.payload).toEqual({
      user_id: "user-1",
      lottery_id: "megasena",
      numbers: [1, 2, 3, 4, 5, 6],
      strategy: "Quente",
      score: 82,
      // Campos opcionais ausentes viram null, não undefined.
      grade: null,
      label: "meu jogo",
    });
  });
});

describe("modalidades com campos extras", () => {
  it("não são representadas por um number[]", () => {
    for (const id of ["supersete", "maismilionaria", "timemania", "diadesorte", "federal"]) {
      const lottery = LOTTERIES.find((l) => l.id === id)!;
      const numbers = Array.from({ length: lottery.pick }, (_, i) => i + 1);
      expect(isValidSimpleBolaoGame(numbers, lottery)).toBe(false);
    }
  });
});

describe("gerador", () => {
  it("não apresenta nem salva nada quando algum jogo é incompatível com o volante", () => {
    const valido = [1, 2, 3, 4, 5, 6];
    const deOutraModalidade = Array.from({ length: lotofacil.pick }, (_, i) => i + 1);

    expect(allGamesValidForLottery([valido], mega)).toBe(true);
    // Tudo-ou-nada: um jogo inválido invalida o lote inteiro.
    expect(allGamesValidForLottery([valido, deOutraModalidade], mega)).toBe(false);
    expect(allGamesValidForLottery([], mega)).toBe(false);
  });

  it("não reaproveita resultados de outra modalidade entre trocas de volante", () => {
    // A identidade da instância é a modalidade: trocar de modalidade remonta o
    // gerador e descarta os resultados anteriores.
    expect(generatorInstanceKey("megasena")).not.toBe(generatorInstanceKey("lotofacil"));
    expect(generatorInstanceKey("megasena")).toBe("megasena");
  });
});
