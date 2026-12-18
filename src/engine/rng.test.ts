import { describe, expect, it } from "vitest";
import { deriveSeed, freshSeed, makeRng } from "./rng";

describe("deriveSeed / freshSeed — rajada sem duplicatas", () => {
  it("deriveSeed é distinta para cada índice e reproduzível", () => {
    const seeds = Array.from({ length: 5000 }, (_, i) => deriveSeed(12345, i));
    expect(new Set(seeds).size).toBe(5000);
    expect(deriveSeed(12345, 7)).toBe(deriveSeed(12345, 7));
    expect(deriveSeed(1, 7)).not.toBe(deriveSeed(2, 7));
  });

  it("freshSeed nunca repete em rajada (mesmo milissegundo)", () => {
    const seeds = Array.from({ length: 10000 }, () => freshSeed());
    expect(new Set(seeds).size).toBe(10000);
  });

  it("makeRng com seed 0 não trava", () => {
    const rng = makeRng(0);
    const values = Array.from({ length: 100 }, () => rng());
    expect(new Set(values).size).toBeGreaterThan(90);
    values.forEach((v) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); });
  });
});
