/**
 * Matrizes de fechamento (wheeling) pré-computadas e FIXAS.
 *
 * Regra de honestidade: `guarantee` é o pior caso REAL provado por teste
 * exaustivo sobre todos os cenários em que os `pick` sorteados caem dentro
 * da base (ver wheelingMatrices.test.ts) — nunca uma meta aspiracional.
 * A garantia é sempre condicional a essa hipótese; fora dela, nada é
 * garantido, e nenhuma matriz aumenta a probabilidade de sorteio.
 * Nenhuma matriz é gerada com Math.random: os jogos são os mesmos a cada
 * carga. Matrizes legadas inutilizáveis têm guarantee 0 (sem garantia
 * provada) e são bloqueadas por isUsableWheelingMatrix/applyWheelingMatrix.
 */

import {
  binomial,
  megaSena8_28,
  megaSena7_7,
  quina6_6,
  quina7_21,
  lotofacil16_16,
  validateWheelCoverage,
} from "@/engine/wheeling/coverageValidator";

// ═══════════════════════════════════════════
// LOTOFÁCIL: 21 → 50 jogos → PLAN 21X50
// ═══════════════════════════════════════════
/**
 * Matriz fixa (não gerada em runtime): cada linha lista os 6 índices da
 * base de 21 que o jogo OMITE. Construída offline por cobertura gulosa
 * determinística e provada exaustivamente em teste: se as 15 sorteadas
 * caírem na base, o melhor jogo tem no mínimo 12 acertos (pior caso exato;
 * 13+ em 89,95% desses cenários condicionais, sem garantia de 13).
 */
const LOTOFACIL_21_50_EXCLUSIONS: number[][] = [
  [1,3,4,5,17,19], [9,10,12,14,15,20], [0,2,6,8,11,16], [7,11,13,17,18,20], [5,6,7,12,13,18],
  [1,2,3,8,10,15], [0,4,9,14,18,19], [4,7,13,15,16,19], [3,6,9,14,16,17], [0,1,2,5,12,20],
  [4,5,8,9,10,11], [1,7,8,10,12,19], [2,3,6,13,14,20], [0,11,12,14,15,17], [3,4,5,10,16,18],
  [1,2,4,6,9,17], [1,15,16,18,19,20], [0,3,9,10,11,13], [5,7,8,14,16,17], [0,3,6,7,12,19],
  [1,10,12,14,16,20], [2,7,9,11,15,18], [2,8,12,13,17,19], [0,3,4,8,15,20], [5,6,9,11,19,20],
  [6,10,15,17,18,19], [1,8,9,13,16,18], [1,2,4,11,13,14], [0,5,6,13,14,15], [2,4,7,10,16,20],
  [4,6,8,11,12,18], [1,3,7,11,14,18], [2,5,9,12,16,19], [0,2,10,17,18,20], [0,1,5,7,9,15],
  [3,7,8,9,12,20], [3,11,12,13,16,17], [0,8,10,13,14,19], [1,5,6,10,11,17], [2,3,5,14,15,18],
  [0,4,7,10,12,17], [1,6,8,13,15,20], [3,5,8,11,19,20], [4,5,6,12,15,16], [2,6,7,9,10,14],
  [4,7,11,14,19,20], [0,5,9,16,17,20], [0,1,6,16,18,19], [3,9,13,15,17,19], [4,5,10,13,18,20],
];

function generateLotofacil21_50(): number[][] {
  const all21 = Array.from({ length: 21 }, (_, i) => i);
  return LOTOFACIL_21_50_EXCLUSIONS.map(excl => {
    const exSet = new Set(excl);
    return all21.filter(i => !exSet.has(i));
  });
}

// ═══════════════════════════════════════════
// LOTOFÁCIL: 19 → 5 jogos → PLAN 19X5
// ═══════════════════════════════════════════
function generateLotofacil19_5(): number[][] {
  const all19 = Array.from({ length: 19 }, (_, i) => i);
  const games: number[][] = [];
  for (let i = 0; i < 5; i++) {
    const offset = i * 3;
    const indices: number[] = [];
    for (let j = 0; j < 15; j++) indices.push(all19[(offset + j) % 19]);
    games.push(indices.sort((a, b) => a - b));
  }
  return games;
}

// ═══════════════════════════════════════════
// LOTOFÁCIL: 17 → 8 jogos → PLAN 17X8
// ═══════════════════════════════════════════
function generateLotofacil17_8(): number[][] {
  const all17 = Array.from({ length: 17 }, (_, i) => i);
  const games: number[][] = [];
  for (let i = 0; i < 8; i++) {
    const excl = [(i * 2) % 17, (i * 2 + 1) % 17];
    const exSet = new Set(excl);
    games.push(all17.filter(idx => !exSet.has(idx)).sort((a, b) => a - b));
  }
  return games;
}

// ═══════════════════════════════════════════
// LOTOFÁCIL: 6 fixas → 13 jogos → PLAN 6X13
// ═══════════════════════════════════════════
function generateLotofacil6_13(): number[][] {
  const all6 = Array.from({ length: 6 }, (_, i) => i);
  const remaining = Array.from({ length: 19 }, (_, i) => i + 6);
  const games: number[][] = [];
  for (let i = 0; i < 13; i++) {
    // Determinístico (legado bloqueado): rotação fixa, sem Math.random.
    const group = Array.from({ length: 9 }, (_, j) => remaining[(i * 9 + j) % remaining.length]);
    games.push([...all6, ...group].sort((a, b) => a - b));
  }
  return games;
}

// ═══════════════════════════════════════════
// LOTOFÁCIL: 13 → 6 jogos → PLAN 13X6
// ═══════════════════════════════════════════
function generateLotofacil13_6(): number[][] {
  const all13 = Array.from({ length: 13 }, (_, i) => i);
  const games: number[][] = [];
  for (let i = 0; i < 6; i++) {
    const wildcards = [13 + i, 13 + ((i + 1) % 12)];
    games.push([...all13, ...wildcards].sort((a, b) => a - b));
  }
  return games;
}

// ═══════════════════════════════════════════
// LOTOFÁCIL: GF (Inteligente Titan)
// ═══════════════════════════════════════════
function generateLotofacilGF(): number[][] {
  // Construção fixa e demonstrável: cada jogo omite um bloco de 3 índices;
  // os 12 blocos são duas partições da base de 18 (deslocadas de 1). Como
  // a união dos blocos cobre toda a base, qualquer trio omitido pelo
  // sorteio intersecta algum bloco => melhor jogo >= 13 acertos se as 15
  // sorteadas caírem na base. 14 NÃO é garantido (pior caso exato: 13,
  // provado exaustivamente em teste). Nada aqui analisa ciclos/tendências.
  const all18 = Array.from({ length: 18 }, (_, i) => i);
  const blocks: number[][] = [];
  for (let start = 0; start < 18; start += 3) blocks.push([start, start + 1, start + 2]);
  for (let start = 1; start < 18; start += 3) {
    blocks.push([start % 18, (start + 1) % 18, (start + 2) % 18]);
  }
  return blocks.map(block => {
    const exSet = new Set(block);
    return all18.filter(i => !exSet.has(i));
  });
}

// ═══════════════════════════════════════════
// LOTOFÁCIL: 18 → 24 jogos
// ═══════════════════════════════════════════
function generateLotofacil18_14(): number[][] {
  // Matriz fixa corrigida: os padrões antigos garantiam só 13 (anunciado
  // 14). Estes 24 trios omitidos garantem 14 condicionalmente — pior caso
  // exato provado exaustivamente em teste (distribuição: 14 em 792 dos
  // 816 cenários condicionais, 15 em 24).
  const excludePatterns: [number, number, number][] = [
    [15, 16, 17], [12, 13, 14], [9, 10, 11], [6, 7, 8], [3, 4, 5], [0, 1, 2],
    [11, 14, 17], [10, 13, 16], [9, 12, 15], [2, 5, 8], [1, 4, 7], [0, 3, 6],
    [11, 13, 15], [11, 12, 16], [10, 14, 15], [10, 12, 17], [9, 14, 16], [9, 13, 17],
    [2, 4, 6], [2, 3, 7], [1, 5, 6], [1, 3, 8], [0, 5, 7], [0, 4, 8],
  ];
  const all18 = Array.from({ length: 18 }, (_, i) => i);
  return excludePatterns.map(excl => {
    const exSet = new Set(excl);
    return all18.filter(i => !exSet.has(i));
  });
}

// ═══════════════════════════════════════════
// MATRIX EXPORTS
// ═══════════════════════════════════════════

export const WHEELING_MATRICES = {
  lotofacil_21_50: {
    name: "PLAN 21X50",
    description: "21 dezenas → 50 jogos fixos. Garantia condicional provada: ao menos 12 acertos em um jogo se as 15 sorteadas caírem na base (13 não é garantido).",
    lottery: "lotofacil",
    baseSize: 21,
    pick: 15,
    guarantee: 12,
    efficiency: "100% condicional (≥12)",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: generateLotofacil21_50(),
  },
  lotofacil_19_5: {
    name: "PLAN 19X5",
    description: "19 dezenas → 5 jogos fixos. Garantia condicional provada: ao menos 12 acertos em um jogo se as 15 sorteadas caírem na base.",
    lottery: "lotofacil",
    baseSize: 19,
    pick: 15,
    guarantee: 12,
    efficiency: "100% condicional (≥12)",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: generateLotofacil19_5(),
  },
  lotofacil_17_8: {
    name: "PLAN 17X8",
    description: "17 dezenas → 8 jogos fixos. Garantia condicional provada: ao menos 14 acertos em um jogo se as 15 sorteadas caírem na base.",
    lottery: "lotofacil",
    baseSize: 17,
    pick: 15,
    guarantee: 14,
    efficiency: "100% condicional (≥14)",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: generateLotofacil17_8(),
  },
  lotofacil_6_13: {
    name: "PLAN 6X13",
    description: "Matriz legada bloqueada: índices fora da base declarada, sem garantia provada. Não usar.",
    lottery: "lotofacil",
    baseSize: 6,
    pick: 15,
    guarantee: 0,
    efficiency: "Sem prova",
    probability: "Sem garantia provada",
    coverage: "Bloqueada",
    games: generateLotofacil6_13(),
  },
  lotofacil_13_6: {
    name: "PLAN 13X6",
    description: "Matriz legada bloqueada: índices fora da base declarada, sem garantia provada. Não usar.",
    lottery: "lotofacil",
    baseSize: 13,
    pick: 15,
    guarantee: 0,
    efficiency: "Sem prova",
    probability: "Sem garantia provada",
    coverage: "Bloqueada",
    games: generateLotofacil13_6(),
  },
  lotofacil_gf: {
    name: "PLAN GF",
    description: "18 dezenas → 12 jogos fixos. Garantia condicional provada: ao menos 13 acertos em um jogo se as 15 sorteadas caírem na base (14 não é garantido).",
    lottery: "lotofacil",
    baseSize: 18,
    pick: 15,
    guarantee: 13,
    efficiency: "100% condicional (≥13)",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: generateLotofacilGF(),
  },
  lotofacil_18_14: {
    name: "PLAN 18X24",
    description: "18 dezenas → 24 jogos fixos. Garantia condicional provada: ao menos 14 acertos em um jogo se as 15 sorteadas caírem na base.",
    lottery: "lotofacil",
    baseSize: 18,
    pick: 15,
    guarantee: 14,
    efficiency: "100% condicional (≥14)",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: generateLotofacil18_14(),
  },

  // ─── Matrizes matemáticas reais (garantia demonstrada por combinatória) ───
  lotofacil_16_16: {
    name: "MATH 16X16",
    description: "16 dezenas → 16 jogos (todas as C(16,15) combinações). Garantia condicional provada: 15 acertos se as 15 sorteadas caírem na base.",
    lottery: "lotofacil",
    baseSize: 16,
    pick: 15,
    guarantee: 15,
    efficiency: "100% condicional",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: lotofacil16_16(),
  },
  megasena_8_28: {
    name: "MATH MEGA 8X28",
    description: "8 dezenas → 28 jogos. Garantia matemática: SENA se os 6 sorteados estiverem na base (C(8,6)).",
    lottery: "megasena",
    baseSize: 8,
    pick: 6,
    guarantee: 6,
    efficiency: "100% condicional",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: megaSena8_28(),
  },
  megasena_7_7: {
    name: "MATH MEGA 7X7",
    description: "7 dezenas → 7 jogos. Garantia matemática: SENA se os 6 sorteados estiverem na base (C(7,6)).",
    lottery: "megasena",
    baseSize: 7,
    pick: 6,
    guarantee: 6,
    efficiency: "100% condicional",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: megaSena7_7(),
  },
  quina_6_6: {
    name: "MATH QUINA 6X6",
    description: "6 dezenas → 6 jogos. Garantia matemática: QUINA se os 5 sorteados estiverem na base (C(6,5)).",
    lottery: "quina",
    baseSize: 6,
    pick: 5,
    guarantee: 5,
    efficiency: "100% condicional",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: quina6_6(),
  },
  quina_7_21: {
    name: "MATH QUINA 7X21",
    description: "7 dezenas → 21 jogos. Garantia matemática: QUINA se os 5 sorteados estiverem na base (C(7,5)).",
    lottery: "quina",
    baseSize: 7,
    pick: 5,
    guarantee: 5,
    efficiency: "100% condicional",
    probability: "Condicional à base",
    coverage: "Provada (exaustiva)",
    games: quina7_21(),
  },
};

export type WheelingMatrixId = keyof typeof WHEELING_MATRICES;

/** Verifica se a matriz pode gerar jogos reais sem índices artificiais. */
export function isUsableWheelingMatrix(matrixId: WheelingMatrixId): boolean {
  const matrix = WHEELING_MATRICES[matrixId];
  return matrix.games.length > 0 && matrix.games.every(game =>
    game.length === matrix.pick && new Set(game).size === matrix.pick &&
    game.every(idx => Number.isInteger(idx) && idx >= 0 && idx < matrix.baseSize));
}

export function getMatricesForLottery(lotteryId: string) {
  return Object.entries(WHEELING_MATRICES)
    .filter(([_, m]) => m.lottery === lotteryId)
    .map(([id, m]) => ({ ...m, id: id as WheelingMatrixId }));
}

export function applyWheelingMatrix(
  matrixId: WheelingMatrixId,
  baseNumbers: number[]
): { games: number[][]; matrix: typeof WHEELING_MATRICES[WheelingMatrixId]; error?: string } {
  const matrix = WHEELING_MATRICES[matrixId];
  if (baseNumbers.length < matrix.baseSize) {
    return { games: [], matrix, error: `Necessário ${matrix.baseSize} dezenas, fornecidas ${baseNumbers.length}.` };
  }
  if (baseNumbers.length !== matrix.baseSize || new Set(baseNumbers).size !== matrix.baseSize ||
      baseNumbers.some(n => !Number.isInteger(n) || n < 1 ||
        n > (matrix.lottery === "lotofacil" ? 25 : matrix.lottery === "megasena" ? 60 : 80)) ||
      !isUsableWheelingMatrix(matrixId)) {
    return { games: [], matrix, error: "Matriz/base incompatível: geração bloqueada até validação das regras e índices." };
  }
  const sorted = [...baseNumbers].sort((a, b) => a - b);
  const games = matrix.games.map(idxGame => idxGame.map(idx => sorted[idx]).sort((a, b) => a - b));
  return { games, matrix };
}

export function validateMatrix(matrixId: WheelingMatrixId): {
  valid: boolean;
  coveragePercent: number;
  totalDraws: number;
  coveredDraws: number;
  worstCaseHits: number;
  gameCount: number;
  exhaustive: boolean;
} {
  const matrix = WHEELING_MATRICES[matrixId];
  // Cenário: TODOS os números-alvo (pick) caem dentro da base.
  // Reporta a garantia REAL (menor acerto no melhor jogo do desdobramento).
  // Exaustivo para todas as matrizes atuais (maior: C(21,15)=54.264
  // cenários). O teto evita travar a UI se uma matriz futura for grande
  // demais; acima dele o resultado é amostral e `valid` fica false —
  // amostragem nunca é apresentada como garantia provada.
  const totalScenarios = binomial(matrix.baseSize, matrix.pick);
  const result = validateWheelCoverage(
    matrix.games,
    matrix.baseSize,
    matrix.pick,
    matrix.pick,
    matrix.guarantee,
    Math.min(Math.max(totalScenarios, 1), 200_000),
  );
  return {
    valid: matrix.guarantee > 0 && result.exhaustive && result.testedScenarios > 0 &&
      result.guaranteedHits >= matrix.guarantee,
    coveragePercent: Math.round(result.meetsGoalPercent * 100) / 100,
    totalDraws: result.testedScenarios,
    coveredDraws: Math.round((result.meetsGoalPercent / 100) * result.testedScenarios),
    worstCaseHits: result.guaranteedHits,
    gameCount: matrix.games.length,
    exhaustive: result.exhaustive,
  };
}

