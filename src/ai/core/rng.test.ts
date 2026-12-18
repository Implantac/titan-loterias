import { describe, expect, it } from "vitest";
import { createXorshift32, hashStringToSeed, shuffleInPlace, shuffled } from "./rng";

describe("RNG determinístico", () => {
  it("xorshift32 é reproduzível com a mesma seed e fica em [0,1)", () => {
    const a = createXorshift32(12345);
    const b = createXorshift32(12345);
    for (let i = 0; i < 500; i++) {
      const x = a.next();
      expect(x).toBe(b.next());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it("hashStringToSeed é estável e sensível ao caso", () => {
    expect(hashStringToSeed("megasena")).toBe(hashStringToSeed("megasena"));
    expect(hashStringToSeed("megasena")).not.toBe(hashStringToSeed("MegaSena"));
  });
});

describe("shuffleInPlace / shuffled", () => {
  it("é uma permutação: não perde, não duplica e não altera a entrada de `shuffled`", () => {
    const input = Array.from({ length: 60 }, (_, i) => i + 1);
    const copy = [...input];
    const out = shuffled(input, createXorshift32(7).next);
    expect(input).toEqual(copy); // entrada intacta
    expect(out).toHaveLength(input.length);
    expect([...out].sort((a, b) => a - b)).toEqual(input);
    expect(new Set(out).size).toBe(input.length);
  });

  it("`shuffleInPlace` altera o próprio array e devolve a mesma referência", () => {
    const input = [1, 2, 3, 4, 5];
    const out = shuffleInPlace(input, createXorshift32(3).next);
    expect(out).toBe(input);
    expect([...input].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });

  it("com a mesma seed produz a mesma ordem (auditoria reproduzível)", () => {
    const input = Array.from({ length: 25 }, (_, i) => i + 1);
    const a = shuffled(input, createXorshift32(99).next);
    const b = shuffled(input, createXorshift32(99).next);
    expect(a).toEqual(b);
  });

  it("cobre todas as posições e não deixa elementos parados como o sort-comparador aleatório", () => {
    // O `sort(() => Math.random() - 0.5)` tende a deixar a primeira e a última
    // posições quase fixas. Aqui verificamos que toda posição recebe uma
    // variedade ampla de valores ao longo de várias execuções.
    const size = 10;
    const input = Array.from({ length: size }, (_, i) => i);
    const seenAtPosition: Array<Set<number>> = Array.from({ length: size }, () => new Set<number>());
    const rng = createXorshift32(2024);
    for (let run = 0; run < 400; run++) {
      const out = shuffled(input, rng.next);
      out.forEach((value, index) => seenAtPosition[index].add(value));
    }
    // Cada posição deve ter visto pelo menos 80% dos valores possíveis.
    const floor = Math.floor(size * 0.8);
    for (let i = 0; i < size; i++) {
      expect(seenAtPosition[i].size, `posição ${i} só recebeu ${seenAtPosition[i].size} valores`).toBeGreaterThanOrEqual(floor);
    }
  });

  it("lida com arrays vazios e de um elemento", () => {
    expect(shuffled([], Math.random)).toEqual([]);
    expect(shuffled([42], Math.random)).toEqual([42]);
  });
});

describe("xorshift32 seed 0 e seeds derivadas", () => {
  it("seed 0 não trava em zero", async () => {
    const { createXorshift32: create } = await import("./rng");
    const rng = create(0);
    const values = Array.from({ length: 100 }, () => rng.next());
    expect(values.some((v) => v !== 0)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(90);
  });

  it("deriveSeed/freshSeed são únicas em rajada", async () => {
    const { deriveSeed, freshSeed } = await import("./rng");
    expect(new Set(Array.from({ length: 5000 }, (_, i) => deriveSeed(99, i))).size).toBe(5000);
    expect(new Set(Array.from({ length: 5000 }, () => freshSeed())).size).toBe(5000);
  });
});
