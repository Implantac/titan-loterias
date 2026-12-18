/**
 * Wheeling Engine — fechamentos com cobertura condicional honesta.
 *
 * Regras (ver análise do apostador / AGENTS.md):
 * - "Garantia" é sempre condicional: vale somente se todos os números
 *   sorteados caírem dentro da base escolhida. Não aumenta probabilidade.
 * - Nunca entregar cobertura mais fraca que a pedida sem avisar: se a
 *   matriz/greedy não atinge o pedido, o resultado traz
 *   `guaranteeMet=false`, `guarantee` = pior caso realmente entregue
 *   (provado exaustivamente quando `exhaustiveValidation=true`) e o texto
 *   diz explicitamente que ficou abaixo do pedido, com a cobertura real
 *   calculada na faixa pedida.
 * - Amostragem não é prova: caminho amostral (bases grandes sem matriz)
 *   é determinístico (seed) e marcado como não comprovado.
 */

import { getLotteryRules } from "../knowledge/lotteriesKnowledge";
import {
  WHEELING_MATRICES, applyWheelingMatrix, isUsableWheelingMatrix,
  type WheelingMatrixId,
} from "./wheelingMatrices";
import type { WheelingRequest, WheelingResult, CoverageValidation } from "../core/aiTypes";
import { createXorshift32, hashStringToSeed, type Rng } from "../core/rng";
import { binomial, combinations } from "@/engine/wheeling/coverageValidator";

export interface WheelingOutcome extends WheelingResult {
  /** Garantia pedida pelo chamador. */
  requestedGuarantee: number;
  /** True somente se o pior caso PROVADO (exaustivo) atinge o pedido. */
  guaranteeMet: boolean;
  /** True se a validação enumerou todos os cenários condicionais. */
  exhaustiveValidation: boolean;
}

/** Acima disto, greedy exaustivo (candidatos × cenários) fica caro demais. */
const EXHAUSTIVE_GREEDY_LIMIT = 6_000;
/** Teto de cenários enumerados na validação exaustiva. */
const EXHAUSTIVE_VALIDATION_LIMIT = 200_000;

function popcount32(x: number): number {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function maskOf(indices: number[]): number {
  return indices.reduce((m, i) => m | (1 << i), 0);
}

interface ValidationDetail extends CoverageValidation {
  exhaustive: boolean;
}

/**
 * Cobertura real dos jogos entregues, na hipótese condicional (todos os
 * sorteados dentro da base): % de cenários em que o melhor jogo atinge
 * `requestedGuarantee`, e o pior caso. Exaustivo quando viável; senão
 * amostragem determinística com a seed fornecida (não é prova).
 */
function validateDelivered(
  games: number[][],
  base: number[],
  pick: number,
  requestedGuarantee: number,
  rng: Rng,
): ValidationDetail {
  const n = base.length;
  const indexOf = new Map(base.map((v, i) => [v, i]));
  const gameIndices = games.map(g => g.map(v => indexOf.get(v) ?? -1));
  const total = binomial(n, pick);
  const exhaustive = total <= EXHAUSTIVE_VALIDATION_LIMIT;
  const draws = exhaustive
    ? combinations(n, pick)
    : sampleIndexCombinations(n, pick, 20_000, rng);

  let covered = 0;
  let worstCase = pick;
  if (n <= 30) {
    const gameMasks = gameIndices.map(maskOf);
    for (const draw of draws) {
      const dm = maskOf(draw);
      let best = 0;
      for (const gm of gameMasks) best = Math.max(best, popcount32(dm & gm));
      if (best >= requestedGuarantee) covered++;
      if (best < worstCase) worstCase = best;
    }
  } else {
    const gameSets = gameIndices.map(g => new Set(g));
    for (const draw of draws) {
      let best = 0;
      for (const gs of gameSets) {
        let h = 0;
        for (const i of draw) if (gs.has(i)) h++;
        if (h > best) best = h;
      }
      if (best >= requestedGuarantee) covered++;
      if (best < worstCase) worstCase = best;
    }
  }

  const coveragePercent = draws.length > 0 ? (covered / draws.length) * 100 : 0;
  return {
    // "Válido" = pedido comprovado em TODOS os cenários. Amostral ou
    // cobertura parcial nunca é válido, mesmo com percentual alto.
    valid: exhaustive && draws.length > 0 && coveragePercent === 100,
    coveragePercent,
    worstCase: draws.length > 0 ? worstCase : 0,
    testedCombinations: draws.length,
    exhaustive,
  };
}

function sampleIndexCombinations(n: number, k: number, count: number, rng: Rng): number[][] {
  const result: number[][] = [];
  const seen = new Set<string>();
  for (let attempt = 0; attempt < count * 3 && result.length < count; attempt++) {
    const pool = Array.from({ length: n }, (_, i) => i);
    const combo: number[] = [];
    for (let j = 0; j < k; j++) {
      const idx = Math.floor(rng.next() * pool.length);
      combo.push(pool[idx]);
      pool.splice(idx, 1);
    }
    combo.sort((a, b) => a - b);
    const key = combo.join(",");
    if (!seen.has(key)) { seen.add(key); result.push(combo); }
  }
  return result;
}

/**
 * Greedy set cover determinístico: escolhe jogos (índices na base) que
 * cobrem cenários de sorteio com >= guarantee acertos. Empates resolvidos
 * pelo menor índice do candidato — mesma entrada, mesma saída.
 */
function greedyCover(
  candidates: number[][],
  draws: number[][],
  baseSize: number,
  guarantee: number,
  maxGames: number,
): number[][] {
  const useMasks = baseSize <= 30;
  const drawMasks = useMasks ? draws.map(maskOf) : [];
  const drawSets = useMasks ? [] : draws.map(d => new Set(d));

  // Lista de cenários cobertos por candidato (evita recalcular hits).
  const coverageLists: number[][] = candidates.map(candidate => {
    const list: number[] = [];
    if (useMasks) {
      const cm = maskOf(candidate);
      for (let d = 0; d < draws.length; d++) {
        if (popcount32(cm & drawMasks[d]) >= guarantee) list.push(d);
      }
    } else {
      const cs = new Set(candidate);
      for (let d = 0; d < draws.length; d++) {
        let h = 0;
        for (const i of drawSets[d]) if (cs.has(i)) h++;
        if (h >= guarantee) list.push(d);
      }
    }
    return list;
  });

  const uncovered = new Array<boolean>(draws.length).fill(true);
  let uncoveredCount = draws.length;
  const used = new Array<boolean>(candidates.length).fill(false);
  const selected: number[][] = [];

  while (uncoveredCount > 0 && selected.length < maxGames) {
    let bestIdx = -1;
    let bestCount = 0;
    for (let c = 0; c < candidates.length; c++) {
      if (used[c]) continue;
      let count = 0;
      for (const d of coverageLists[c]) if (uncovered[d]) count++;
      if (count > bestCount) { bestCount = count; bestIdx = c; }
    }
    if (bestIdx === -1 || bestCount === 0) break;
    used[bestIdx] = true;
    selected.push(candidates[bestIdx]);
    for (const d of coverageLists[bestIdx]) {
      if (uncovered[d]) { uncovered[d] = false; uncoveredCount--; }
    }
  }
  return selected;
}

function matricesFor(lotteryId: string, baseSize: number, pick: number) {
  return (Object.keys(WHEELING_MATRICES) as WheelingMatrixId[])
    .filter(id => {
      const m = WHEELING_MATRICES[id];
      return m.lottery === lotteryId && m.baseSize === baseSize &&
        m.pick === pick && isUsableWheelingMatrix(id);
    })
    .map(id => ({ id, matrix: WHEELING_MATRICES[id] }));
}

function buildOutcome(params: {
  games: number[][];
  base: number[];
  pick: number;
  requestedGuarantee: number;
  ticketPrice: number;
  validation: ValidationDetail;
  sourceLabel: string;
}): WheelingOutcome {
  const { games, base, pick, requestedGuarantee, ticketPrice, validation, sourceLabel } = params;
  const estimatedCost = games.length * ticketPrice;
  // Garantia entregue = pior caso calculado. Só é "garantia" de verdade
  // quando a validação foi exaustiva; amostral é pior caso OBSERVADO.
  const delivered = validation.worstCase;
  const guaranteeMet = validation.exhaustive && delivered >= requestedGuarantee;
  const conditional =
    `se os ${pick} números sorteados estiverem dentro da base de ${base.length} dezenas`;
  const coverageText =
    `cobertura na faixa pedida (${requestedGuarantee}+): ${validation.coveragePercent.toFixed(1)}% ` +
    `dos ${validation.testedCombinations.toLocaleString("pt-BR")} cenários condicionais ` +
    `${validation.exhaustive ? "enumerados (exaustivo)" : "amostrados (amostragem não comprova garantia)"}`;

  let explanation: string;
  if (guaranteeMet) {
    explanation =
      `${sourceLabel}: ${games.length} jogos. Garantia condicional provada: ${conditional}, ` +
      `pelo menos um jogo terá no mínimo ${delivered} acertos (pedido: ${requestedGuarantee}). ` +
      `${coverageText}. Custo estimado: R$ ${estimatedCost.toFixed(2)}. ` +
      `Isso não aumenta a probabilidade de sorteio.`;
  } else if (validation.exhaustive) {
    explanation =
      `ATENÇÃO: cobertura entregue mais fraca que a pedida. ${sourceLabel}: ${games.length} jogos ` +
      `garantem condicionalmente ${delivered} acertos (${conditional}), abaixo dos ` +
      `${requestedGuarantee} pedidos — ${requestedGuarantee} NÃO é garantido. ` +
      `${coverageText}. Custo estimado: R$ ${estimatedCost.toFixed(2)}. ` +
      `Isso não aumenta a probabilidade de sorteio.`;
  } else {
    explanation =
      `ATENÇÃO: sem garantia provada. ${sourceLabel}: ${games.length} jogos gerados por ` +
      `amostragem determinística; pior caso observado na amostra: ${delivered} acertos ` +
      `(${conditional}), e o pedido de ${requestedGuarantee} não foi comprovado. ` +
      `${coverageText}. Custo estimado: R$ ${estimatedCost.toFixed(2)}. ` +
      `Isso não aumenta a probabilidade de sorteio.`;
  }

  return {
    games,
    baseNumbers: base,
    totalGames: games.length,
    guarantee: delivered,
    requestedGuarantee,
    guaranteeMet,
    exhaustiveValidation: validation.exhaustive,
    estimatedCost,
    coverageValidation: {
      valid: validation.valid,
      coveragePercent: validation.coveragePercent,
      worstCase: validation.worstCase,
      testedCombinations: validation.testedCombinations,
    },
    explanation,
  };
}

function emptyOutcome(
  base: number[], requestedGuarantee: number, explanation: string,
): WheelingOutcome {
  return {
    games: [], baseNumbers: base, totalGames: 0, guarantee: 0,
    requestedGuarantee, guaranteeMet: false, exhaustiveValidation: false,
    estimatedCost: 0,
    coverageValidation: { valid: false, coveragePercent: 0, worstCase: 0, testedCombinations: 0 },
    explanation,
  };
}

export function generateWheeling(request: WheelingRequest & { rng?: Rng }): WheelingOutcome {
  const rules = getLotteryRules(request.lotteryId);
  const { baseNumbers, guarantee: requestedGuarantee, pick } = request;

  if (!Array.isArray(baseNumbers) || baseNumbers.length === 0 ||
      !Number.isFinite(pick) || !Number.isFinite(requestedGuarantee) || pick <= 0) {
    return emptyOutcome(
      Array.isArray(baseNumbers) ? [...baseNumbers] : [],
      Number.isFinite(requestedGuarantee) ? requestedGuarantee : 0,
      "Entrada inválida para fechamento.",
    );
  }
  const base = [...new Set(baseNumbers)].sort((a, b) => a - b);

  if (base.length < pick) {
    return emptyOutcome(base, requestedGuarantee,
      `Erro: necessário pelo menos ${pick} números base.`);
  }
  if (requestedGuarantee > pick) {
    return emptyOutcome(base, requestedGuarantee,
      `Pedido impossível: garantia de ${requestedGuarantee} acertos excede os ${pick} números por jogo. Nenhum fechamento foi gerado.`);
  }

  // Seed determinística por padrão (AGENTS.md: engines reproduzíveis);
  // o chamador pode injetar a própria.
  const rng = request.rng ?? createXorshift32(hashStringToSeed(
    `${request.lotteryId}::wheeling::${base.join(",")}::${pick}::${requestedGuarantee}`,
  ));

  if (base.length === pick) {
    const validation = validateDelivered([base], base, pick, requestedGuarantee, rng);
    return buildOutcome({
      games: [base], base, pick, requestedGuarantee,
      ticketPrice: rules.ticketPrice, validation,
      sourceLabel: "Único jogo possível com a base",
    });
  }

  const available = matricesFor(request.lotteryId, base.length, pick);

  // 1) Matriz pré-computada que ATINGE o pedido (comparação correta:
  //    guarantee da matriz >= pedido). Entre as que atingem, a mais barata.
  const meeting = available
    .filter(({ matrix }) => matrix.guarantee >= requestedGuarantee)
    .sort((a, b) => a.matrix.games.length - b.matrix.games.length ||
      a.matrix.guarantee - b.matrix.guarantee);
  if (meeting.length > 0) {
    const { id, matrix } = meeting[0];
    const { games } = applyWheelingMatrix(id, base);
    if (games.length > 0) {
      return buildOutcome({
        games, base, pick, requestedGuarantee, ticketPrice: rules.ticketPrice,
        validation: validateDelivered(games, base, pick, requestedGuarantee, rng),
        sourceLabel: `Matriz fixa "${matrix.name}"`,
      });
    }
  }

  const totalScenarios = binomial(base.length, pick);

  // 2) Greedy exaustivo quando viável: cobre TODOS os cenários
  //    condicionais na faixa pedida, logo atinge o pedido com prova.
  if (totalScenarios <= EXHAUSTIVE_GREEDY_LIMIT) {
    const allIndexGames = combinations(base.length, pick);
    const selected = greedyCover(
      allIndexGames, allIndexGames, base.length, requestedGuarantee, allIndexGames.length,
    );
    const games = selected.map(idxGame => idxGame.map(i => base[i]));
    return buildOutcome({
      games, base, pick, requestedGuarantee, ticketPrice: rules.ticketPrice,
      validation: validateDelivered(games, base, pick, requestedGuarantee, rng),
      sourceLabel: "Fechamento guloso exaustivo",
    });
  }

  // 3) Base grande sem matriz que atinja o pedido: entrega a matriz mais
  //    forte disponível, AVISANDO que é mais fraca que o pedido (o texto e
  //    os campos refletem o entregue, com cobertura real calculada).
  if (available.length > 0) {
    const strongest = [...available].sort((a, b) =>
      b.matrix.guarantee - a.matrix.guarantee ||
      a.matrix.games.length - b.matrix.games.length)[0];
    const { games } = applyWheelingMatrix(strongest.id, base);
    if (games.length > 0) {
      return buildOutcome({
        games, base, pick, requestedGuarantee, ticketPrice: rules.ticketPrice,
        validation: validateDelivered(games, base, pick, requestedGuarantee, rng),
        sourceLabel: `Matriz fixa "${strongest.matrix.name}" (a mais forte para esta base)`,
      });
    }
  }

  // 4) Sem matriz e base grande: greedy amostral determinístico.
  //    Validação em amostra separada; resultado marcado como não provado.
  const candidateCount = base.length <= 30 ? 2_000 : 500;
  const drawCount = base.length <= 30 ? 5_000 : 2_000;
  const candidates = sampleIndexCombinations(base.length, pick, candidateCount, rng);
  const draws = sampleIndexCombinations(base.length, pick, drawCount, rng);
  const selected = greedyCover(candidates, draws, base.length, requestedGuarantee, 500);
  const games = selected.map(idxGame => idxGame.map(i => base[i]));
  return buildOutcome({
    games, base, pick, requestedGuarantee, ticketPrice: rules.ticketPrice,
    validation: validateDelivered(games, base, pick, requestedGuarantee, rng),
    sourceLabel: "Fechamento guloso amostral",
  });
}

/**
 * Opções de fechamento com garantia PROVADA: derivadas das matrizes fixas
 * utilizáveis (pior caso exaustivo em teste), nunca de estimativas.
 */
export function getWheelingOptions(
  lotteryId: string,
): { base: number; estimatedGames: number; guarantee: number }[] {
  const options = (Object.keys(WHEELING_MATRICES) as WheelingMatrixId[])
    .filter(id => WHEELING_MATRICES[id].lottery === lotteryId && isUsableWheelingMatrix(id))
    .map(id => {
      const m = WHEELING_MATRICES[id];
      return { base: m.baseSize, estimatedGames: m.games.length, guarantee: m.guarantee };
    })
    .sort((a, b) => a.base - b.base || a.estimatedGames - b.estimatedGames);
  if (options.length > 0) return options;

  // Sem matriz: todas as C(pick+1, pick) combinações garantem `pick`
  // condicionalmente (o sorteio dentro da base é um dos jogos).
  const pick = getLotteryRules(lotteryId).pick;
  return [{ base: pick + 1, estimatedGames: pick + 1, guarantee: pick }];
}
