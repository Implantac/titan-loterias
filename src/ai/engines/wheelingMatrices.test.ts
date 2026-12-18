import { describe, expect, it } from 'vitest';
import {
  applyWheelingMatrix, validateMatrix, isUsableWheelingMatrix, getMatricesForLottery,
  WHEELING_MATRICES, type WheelingMatrixId,
} from './wheelingMatrices';
import { binomial, validateWheelCoverage } from '@/engine/wheeling/coverageValidator';

describe('matrizes exportáveis', () => {
  it('rejeita base longa e duplicada sem fabricar dezenas', () => {
    expect(applyWheelingMatrix('megasena_7_7', [1, 2, 3, 4, 5, 6, 7, 8]).games).toEqual([]);
    expect(applyWheelingMatrix('megasena_7_7', [1, 2, 3, 4, 5, 6, 6]).games).toEqual([]);
  });
  it('bloqueia índices fora da base em planos legados', () => {
    const result = applyWheelingMatrix('lotofacil_6_13', [1, 2, 3, 4, 5, 6]);
    expect(result.games).toEqual([]);
    expect(result.error).toBeTruthy();
  });
  it('oferece apenas matrizes utilizáveis da modalidade ativa', () => {
    expect(isUsableWheelingMatrix('lotofacil_6_13')).toBe(false);
    const matrices = getMatricesForLottery('megasena').filter(m => isUsableWheelingMatrix(m.id));
    expect(matrices.length).toBeGreaterThan(0);
    expect(matrices.every(m => m.lottery === 'megasena')).toBe(true);
  });
  it('gera jogos válidos para matriz comprovada', () => {
    const base = [1, 2, 3, 4, 5, 6, 7];
    const result = applyWheelingMatrix('megasena_7_7', base);
    expect(result.games).toHaveLength(7);
    expect(result.games.every(g => g.length === 6 && g.every(n => base.includes(n)))).toBe(true);
    expect(validateMatrix('megasena_7_7').valid).toBe(true);
  });
});

describe('garantias provadas exaustivamente (pior caso condicional)', () => {
  // Cenário da garantia: TODOS os `pick` sorteados caem dentro da base.
  // Para cada matriz utilizável, enumeramos TODOS os C(baseSize, pick)
  // cenários (sem amostragem) e exigimos pior caso == guarantee anunciado:
  // nem promessa acima do real, nem subanúncio.
  const usable = (Object.keys(WHEELING_MATRICES) as WheelingMatrixId[])
    .filter(id => isUsableWheelingMatrix(id));

  it.each(usable)('%s: guarantee == pior caso exaustivo', (id) => {
    const m = WHEELING_MATRICES[id];
    const total = binomial(m.baseSize, m.pick);
    const r = validateWheelCoverage(m.games, m.baseSize, m.pick, m.pick, m.guarantee, total);
    expect(r.exhaustive).toBe(true);
    expect(r.testedScenarios).toBe(total);
    expect(r.guaranteedHits).toBe(m.guarantee);
    expect(r.meetsGoalPercent).toBe(100);
    const v = validateMatrix(id);
    expect(v.exhaustive).toBe(true);
    expect(v.valid).toBe(true);
    expect(v.worstCaseHits).toBe(m.guarantee);
    expect(v.coveragePercent).toBe(100);
  });

  it('PLAN GF anuncia 13 (pior caso real) e PLAN 18X24 foi corrigida para garantir 14', () => {
    expect(WHEELING_MATRICES.lotofacil_gf.guarantee).toBe(13);
    expect(WHEELING_MATRICES.lotofacil_18_14.guarantee).toBe(14);
    // 14 é frequente mas não garantido: distribuição exaustiva completa.
    const gf = WHEELING_MATRICES.lotofacil_gf;
    const gfDist = validateWheelCoverage(gf.games, 18, 15, 15, 14, binomial(18, 15));
    expect(gfDist.distribution).toEqual({ 13: 396, 14: 408, 15: 12 });
    const m18 = WHEELING_MATRICES.lotofacil_18_14;
    const dist18 = validateWheelCoverage(m18.games, 18, 15, 15, 14, binomial(18, 15));
    expect(dist18.distribution).toEqual({ 14: 792, 15: 24 });
  });

  it('PLAN 21X50 é fixa e determinística: distribuição exaustiva exata', () => {
    const m = WHEELING_MATRICES.lotofacil_21_50;
    expect(m.guarantee).toBe(12);
    expect(m.games).toHaveLength(50);
    expect(new Set(m.games.map(g => g.join(','))).size).toBe(50);
    const r = validateWheelCoverage(m.games, 21, 15, 15, 13, binomial(21, 15));
    expect(r.testedScenarios).toBe(54264);
    // Se os jogos mudarem (ex.: voltar a gerar aleatoriamente), esta
    // distribuição muda e o teste quebra — é a trava de determinismo.
    expect(r.distribution).toEqual({ 12: 5452, 13: 44278, 14: 4484, 15: 50 });
    expect(r.meetsGoalPercent).toBeCloseTo(89.95, 2);
  });

  it('PLAN GF é fixa: 12 jogos distintos, sem geração aleatória', () => {
    const m = WHEELING_MATRICES.lotofacil_gf;
    expect(m.games).toHaveLength(12);
    expect(new Set(m.games.map(g => g.join(','))).size).toBe(12);
    expect(m.games[0]).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  });

  it('matrizes legadas bloqueadas não anunciam garantia', () => {
    for (const id of ['lotofacil_6_13', 'lotofacil_13_6'] as const) {
      expect(isUsableWheelingMatrix(id)).toBe(false);
      expect(WHEELING_MATRICES[id].guarantee).toBe(0);
      expect(validateMatrix(id).valid).toBe(false);
    }
  });
});
