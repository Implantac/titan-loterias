import { describe, expect, it } from 'vitest';
import { generateWheeling, getWheelingOptions } from './wheelingEngine';
import { WHEELING_MATRICES, isUsableWheelingMatrix, type WheelingMatrixId } from './wheelingMatrices';
import { explainWheeling } from '../explainability/explainEngine';

const base = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('wheelingEngine — nunca promete mais do que entrega', () => {
  it('base 21 pedindo 14: entrega 12 provados e avisa (regressão da comparação invertida)', () => {
    const r = generateWheeling({ lotteryId: 'lotofacil', baseNumbers: base(21), guarantee: 14, pick: 15 });
    expect(r.requestedGuarantee).toBe(14);
    expect(r.guarantee).toBe(12);
    expect(r.guaranteeMet).toBe(false);
    expect(r.exhaustiveValidation).toBe(true);
    expect(r.coverageValidation.valid).toBe(false);
    expect(r.coverageValidation.worstCase).toBe(12);
    expect(r.coverageValidation.testedCombinations).toBe(54264);
    // Cobertura real na faixa pedida: (4484 + 50) / 54264 cenários condicionais.
    expect(r.coverageValidation.coveragePercent).toBeCloseTo((4534 / 54264) * 100, 6);
    expect(r.explanation).toContain('ATENÇÃO');
    expect(r.explanation).toContain('14 NÃO é garantido');
    expect(r.explanation).not.toContain('garantia de 14');
    const text = explainWheeling(r);
    expect(text).toContain('ABAIXO do pedido de 14');
    expect(text).not.toContain('Garantia: 14');
  });

  it('base 18 pedindo 14: matriz 18X24 corrigida atinge o pedido com prova', () => {
    const r = generateWheeling({ lotteryId: 'lotofacil', baseNumbers: base(18), guarantee: 14, pick: 15 });
    expect(r).toMatchObject({ guarantee: 14, guaranteeMet: true, totalGames: 24 });
    expect(r.exhaustiveValidation).toBe(true);
    expect(r.coverageValidation.coveragePercent).toBe(100);
    expect(r.coverageValidation.valid).toBe(true);
    expect(r.coverageValidation.testedCombinations).toBe(816);
    expect(r.explanation).toContain('Garantia condicional provada');
  });

  it('sem matriz que atinja: greedy exaustivo atinge e prova (base 19 pedindo 13)', () => {
    const r = generateWheeling({ lotteryId: 'lotofacil', baseNumbers: base(19), guarantee: 13, pick: 15 });
    expect(r.guaranteeMet).toBe(true);
    expect(r.exhaustiveValidation).toBe(true);
    expect(r.guarantee).toBeGreaterThanOrEqual(13);
    expect(r.coverageValidation.coveragePercent).toBe(100);
    expect(r.coverageValidation.testedCombinations).toBe(3876);
  });

  it('base 18 pedindo 13: usa a matriz fixa mais barata que atinge (GF, 12 jogos)', () => {
    const r = generateWheeling({ lotteryId: 'lotofacil', baseNumbers: base(18), guarantee: 13, pick: 15 });
    expect(r.guaranteeMet).toBe(true);
    expect(r.guarantee).toBe(13);
    expect(r.totalGames).toBe(12);
  });

  it('base 17 pedindo 14 e base 16 pedindo 15: matrizes provadas', () => {
    const r17 = generateWheeling({ lotteryId: 'lotofacil', baseNumbers: base(17), guarantee: 14, pick: 15 });
    expect(r17).toMatchObject({ guarantee: 14, guaranteeMet: true, totalGames: 8 });
    const r16 = generateWheeling({ lotteryId: 'lotofacil', baseNumbers: base(16), guarantee: 15, pick: 15 });
    expect(r16).toMatchObject({ guarantee: 15, guaranteeMet: true, totalGames: 16 });
  });

  it('mega/quina: garantia entregue reflete a matriz, mesmo acima do pedido', () => {
    const mega = generateWheeling({ lotteryId: 'megasena', baseNumbers: base(8), guarantee: 5, pick: 6 });
    expect(mega).toMatchObject({ guarantee: 6, guaranteeMet: true, totalGames: 28 });
    const quina = generateWheeling({ lotteryId: 'quina', baseNumbers: base(7), guarantee: 5, pick: 5 });
    expect(quina).toMatchObject({ guarantee: 5, guaranteeMet: true, totalGames: 21 });
  });

  it('base 20 sem matriz: construção amostral, mas validação exaustiva decide a garantia', () => {
    const req = { lotteryId: 'lotofacil', baseNumbers: base(20), guarantee: 14, pick: 15 };
    const a = generateWheeling(req);
    const b = generateWheeling(req);
    // C(20,15)=15.504 cenários: enumeráveis, logo o pior caso é provado
    // mesmo com construção amostral — e guaranteeMet reflete esse pior caso.
    expect(a.exhaustiveValidation).toBe(true);
    expect(a.coverageValidation.testedCombinations).toBe(15504);
    expect(a.guarantee).toBe(a.coverageValidation.worstCase);
    expect(a.guaranteeMet).toBe(a.guarantee >= 14);
    if (!a.guaranteeMet) expect(a.explanation).toContain('ATENÇÃO');
    expect(a.games).toEqual(b.games);
    expect(a.games.length).toBeGreaterThan(0);
    expect(a.games.every(g => g.length === 15 && g.every(n => n >= 1 && n <= 20))).toBe(true);
  });

  it('base 25 sem matriz: validação amostral nunca vira garantia', () => {
    const req = { lotteryId: 'lotofacil', baseNumbers: base(25), guarantee: 14, pick: 15 };
    const a = generateWheeling(req);
    const b = generateWheeling(req);
    expect(a.exhaustiveValidation).toBe(false);
    expect(a.guaranteeMet).toBe(false);
    expect(a.coverageValidation.valid).toBe(false);
    expect(a.explanation).toContain('sem garantia provada');
    expect(a.games).toEqual(b.games);
  });

  it('pedido impossível (garantia > pick) não gera jogos nem promessa', () => {
    const r = generateWheeling({ lotteryId: 'lotofacil', baseNumbers: base(18), guarantee: 16, pick: 15 });
    expect(r.games).toEqual([]);
    expect(r.guarantee).toBe(0);
    expect(r.guaranteeMet).toBe(false);
    expect(r.explanation).toContain('impossível');
  });

  it('getWheelingOptions só lista garantias de matrizes provadas', () => {
    for (const lotteryId of ['lotofacil', 'megasena', 'quina']) {
      const proven = (Object.keys(WHEELING_MATRICES) as WheelingMatrixId[])
        .filter(id => WHEELING_MATRICES[id].lottery === lotteryId && isUsableWheelingMatrix(id))
        .map(id => {
          const m = WHEELING_MATRICES[id];
          return { base: m.baseSize, estimatedGames: m.games.length, guarantee: m.guarantee };
        });
      for (const option of getWheelingOptions(lotteryId)) {
        expect(proven).toContainEqual(option);
      }
    }
    // Regressão: opções antigas prometiam 14 com base 18 em 48 jogos (impossível).
    expect(getWheelingOptions('lotofacil')).not.toContainEqual(
      { base: 18, estimatedGames: 48, guarantee: 14 },
    );
  });
});
