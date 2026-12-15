/**
 * Universo numérico das modalidades que o alerta estatístico pode analisar.
 *
 * Só entram aqui as modalidades cujo resultado é um conjunto de dezenas dentro
 * de um intervalo contínuo `1..total`. Ficam de fora, de propósito:
 *
 * - `supersete`: o resultado são 7 COLUNAS posicionais (cada uma 0..9), não um
 *   conjunto — comparar como `1..N` produzia alertas de "dezena quente" sem
 *   sentido.
 * - `lotomania`: o universo é 00..99 e o apostador marca 50 dezenas; tratar como
 *   `1..N` deslocava toda a estatística.
 * - `maismilionaria`, `federal`: resultado com trevos/campos extras, não um
 *   conjunto simples de dezenas.
 *
 * Este mapa era uma constante local de `alerts-scan/index.ts`; foi extraído para
 * ser testado por comportamento (`tests/...`), e não por leitura do código-fonte.
 */
export interface LotteryUniverseEntry {
  readonly total: number;
  readonly pick: number;
  readonly name: string;
}

export const LOTTERY_UNIVERSE: Readonly<Record<string, LotteryUniverseEntry>> =
  Object.freeze({
    megasena: { total: 60, pick: 6, name: "Mega-Sena" },
    lotofacil: { total: 25, pick: 15, name: "Lotofácil" },
    quina: { total: 80, pick: 5, name: "Quina" },
    duplasena: { total: 50, pick: 6, name: "Dupla Sena" },
    timemania: { total: 80, pick: 7, name: "Timemania" },
    diadesorte: { total: 31, pick: 7, name: "Dia de Sorte" },
  });

/** `true` quando a modalidade pode ser analisada como conjunto de dezenas. */
export function isStatisticallyComparable(lotteryId: string): boolean {
  return Object.prototype.hasOwnProperty.call(LOTTERY_UNIVERSE, lotteryId);
}
