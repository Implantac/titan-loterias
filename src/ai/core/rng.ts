/**
 * AI — Deterministic RNG utilities
 * - No global Math.random overwrite
 * - Seeded, deterministic per request
 */

export interface Rng {
  next(): number; // [0, 1)
}

/** xorshift32 deterministic RNG */
export function createXorshift32(seed: number): Rng {
  // force to uint32; seed 0 é ponto fixo do xorshift (travaria em 0 para
  // sempre), então é remapeada para uma constante não-nula.
  let s = (seed >>> 0) || 0x9e3779b9;
  return {
    next: () => {
      // xorshift32
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return ((s >>> 0) / 4294967296);
    },
  };
}

/** Stable hash => uint32 */
export function hashStringToSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}



/**
 * Embaralha um array **no lugar** com Fisher-Yates (cada permutação tem a mesma
 * probabilidade).
 *
 * Não use `.sort(() => Math.random() - 0.5)`: além de enviesado, ele viola o
 * contrato do comparador — a especificação não garante que os elementos sejam
 * realmente comparados, e a V8 pode deixá-los sem mover. O resultado é que a
 * mesma chamada pode devolver ordens diferentes conforme o motor e o tamanho do
 * array.
 *
 * `rand` recebe um gerador `() => número em [0,1)`, então o chamador pode passar
 * `createXorshift32(seed).next` para obter saída reproduzível.
 */
export function shuffleInPlace<T>(items: T[], rand: () => number = Math.random): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

/** Versão de `shuffleInPlace` que não altera o array de entrada. */
export function shuffled<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  return shuffleInPlace([...items], rand);
}

/** Finalizador splitmix32 — bijetivo em 32 bits. */
function splitmix32(x: number): number {
  let z = x >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  return (z ^ (z >>> 15)) >>> 0;
}

/** Seed do item `index` de uma rajada; distinta para cada índice. */
export function deriveSeed(baseSeed: number, index: number): number {
  return splitmix32((baseSeed >>> 0) ^ Math.imul(index + 1, 0x9e3779b1));
}

const freshBase = (Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0;
let freshCounter = 0;

/**
 * Seed nova e única por chamada (contador monotônico), mesmo em rajada no
 * mesmo milissegundo — `Date.now()` puro colidia e duplicava jogos.
 */
export function freshSeed(): number {
  freshCounter = (freshCounter + 1) >>> 0;
  return splitmix32((freshBase + Math.imul(freshCounter, 0x9e3779b9)) >>> 0);
}
