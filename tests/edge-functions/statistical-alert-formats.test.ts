import { describe, it, expect } from "vitest";
import {
  LOTTERY_UNIVERSE,
  isStatisticallyComparable,
} from "../../supabase/functions/_shared/lottery-universe.ts";
import { AVAILABLE_LOTTERIES } from "../../src/hooks/useAlertsConfig.ts";

/**
 * PROPRIEDADE PROTEGIDA
 * O alerta estatístico só pode tratar como "conjunto de dezenas 1..N" as
 * modalidades em que o resultado realmente é isso. `supersete` (7 colunas
 * posicionais) e `lotomania` (00..99, 50 dezenas) já geraram alertas sem
 * sentido ao serem interpretadas como universo `1..N`.
 *
 * ANTES: este teste lia `alerts-scan/index.ts` e `useAlertsConfig.ts` como texto
 * e procurava a string `supersete:`. Ele passava mesmo que a modalidade fosse
 * reintroduzida em outro formato, e quebrava em qualquer reformatação.
 * AGORA: importa o mapa real e a lista real da interface e cruza os dois.
 */

const PROIBIDAS = ["supersete", "lotomania", "maismilionaria", "federal"] as const;

describe("universo do alerta estatístico", () => {
  it("não inclui modalidades com resultado posicional ou com dezenas 00..99", () => {
    for (const id of PROIBIDAS) {
      expect(Object.keys(LOTTERY_UNIVERSE)).not.toContain(id);
      expect(isStatisticallyComparable(id)).toBe(false);
    }
  });

  it("mantém servidor e interface com exatamente as mesmas modalidades", () => {
    // Divergência entre as duas listas é o bug real: a interface oferece um
    // alerta que o servidor não sabe calcular (ou o contrário).
    expect(Object.keys(LOTTERY_UNIVERSE).sort()).toEqual(
      AVAILABLE_LOTTERIES.map((l) => l.id).sort(),
    );
  });

  it("tem universo coerente em cada modalidade", () => {
    for (const [id, uni] of Object.entries(LOTTERY_UNIVERSE)) {
      expect(uni.total, `${id}.total`).toBeGreaterThan(0);
      expect(uni.pick, `${id}.pick`).toBeGreaterThan(0);
      expect(uni.pick, `${id}: não se pode marcar mais dezenas que o universo`)
        .toBeLessThanOrEqual(uni.total);
      expect(uni.name.trim(), `${id}.name`).not.toBe("");
    }
  });

  it("não expõe modalidade proibida na interface de alertas", () => {
    for (const id of PROIBIDAS) {
      expect(AVAILABLE_LOTTERIES.some((l) => l.id === id)).toBe(false);
    }
  });
});
