/**
 * Random Number Generation — utilitário compartilhado
 * -----------------------------------------------------------------------------
 * O AGENTS.md exige: "Randomized engines accept a seed — tests and audits need
 * reproducible output". Antes cada módulo que precisava de aleatoriedade ou
 * reinventava um PRNG privado ou usava Math.random() puro, o que tornava o
 * resultado impossível de reproduzir e de auditar.
 *
 * Use `makeRng(seed)` em vez de Math.random() em qualquer motor.
 */

/**
 * mulberry32 — PRNG de 32 bits, rápido, com distribuição adequada para
 * amostragem e embaralhamento. Determinístico: mesmo seed → mesma sequência.
 */
/** Finalizador splitmix32 — bijetivo em 32 bits (entradas distintas → saídas distintas). */
function splitmix32(x: number): number {
  let z = x >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  return (z ^ (z >>> 15)) >>> 0;
}

/**
 * Deriva a seed do item `index` de uma rajada a partir de uma seed-base.
 * Seeds derivadas são todas distintas (a derivação é bijetiva no índice),
 * então gerar N jogos em sequência nunca repete a mesma seed — ao contrário
 * de `Date.now()` em milissegundos, que colide dentro da mesma rajada.
 */
export function deriveSeed(baseSeed: number, index: number): number {
  return splitmix32((baseSeed >>> 0) ^ Math.imul(index + 1, 0x9e3779b1));
}

// Base capturada uma vez por processo; o contador garante unicidade por
// chamada mesmo dentro do mesmo milissegundo (incremento ímpar + splitmix
// bijetivo ⇒ seeds distintas até o contador dar a volta em 2^32 chamadas).
const freshBase = (Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0;
let freshCounter = 0;

/** Seed nova e única por chamada — use como default quando nenhuma seed foi dada. */
export function freshSeed(): number {
  freshCounter = (freshCounter + 1) >>> 0;
  return splitmix32((freshBase + Math.imul(freshCounter, 0x9e3779b9)) >>> 0);
}

export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates sobre uma cópia de `arr` usando `rng`. Não muta o original. */
export function shuffleWith<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Embaralhamento com seed. `seed === undefined` cai em Math.random(), o que
 * preserva o comportamento antigo para quem não precisa de reprodutibilidade.
 */
export function shuffleSeeded<T>(arr: T[], seed?: number): T[] {
  return shuffleWith(arr, seed === undefined ? Math.random : makeRng(seed));
}

/** Inteiro em [min, max] inclusivo. */
export function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}
