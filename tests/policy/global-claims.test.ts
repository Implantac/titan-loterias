import { describe, it, expect } from "vitest";
import {
  userFacingSources,
  filesClaiming,
} from "../support/copy-policy.ts";

/**
 * REDE DE SEGURANÇA GLOBAL DE ALEGAÇÕES
 *
 * As promessas abaixo são proibidas em QUALQUER lugar da interface. O teste
 * anterior verificava uma lista de 20 arquivos escolhidos à mão: uma promessa
 * adicionada em uma tela nova passava batido. Este teste varre todo o `src/` e o
 * `index.html`.
 *
 * O que fica de fora, e por quê:
 * - Regras específicas de um arquivo (ex.: `Garantia Estimada por Amostragem` é
 *   legítima na página de matrizes, onde vem acompanhada da explicação de Monte
 *   Carlo, e proibida no resumo executivo) continuam nos testes daquele arquivo.
 * - Identificadores de código (`coverage:`, `origin:`, `titan_bolao_pix_key`)
 *   não são texto de produto.
 *
 * A comparação ignora comentários e normaliza espaços — uma frase quebrada em
 * várias linhas de JSX continua sendo encontrada.
 */

const PROMESSAS_PROIBIDAS = [
  // Dinheiro e prêmio
  "Pix Imediato",
  "Acesso em 30 segundos",
  "Recibo WhatsApp",
  "Prêmio Estimado",
  "Estimativa Líquida de Resgate",
  "PRIZE_ESTIMATES",
  "Lucro Líquido",
  "Retorno Estimado",
  "Expectativa de Retorno",
  "expectedROI",
  "expectedCoverage",
  "estimatedReturn",
  "economia estimada",
  "mantendo a mesma garantia",
  "projetaria",
  "30% de comissão recorrente",
  "Pagamento mínimo R$ 100,00",
  "Cobrança PIX Automática",
  // Promessa de vantagem / predição (garantias honestas, 2026-12-18)
  "melhora minhas chances",
  "maiores probabilidades estatísticas",
  "Predições Finalizadas",
  "caçar o prêmio principal",
  "Caça-Jackpot",
  "viés oficial",
  "IA Premium",
  "convergência máxima",
  "Alta Convergência",
  "modelos preditivos",
  "Machine Learning preditivo",
  "Garantia Amostral",
  "garante matematicamente a cobertura de prêmios",
  "operação sustentável",
  "modalidades previsíveis",
  "JOGO PREMIADO",
  "Análise Quantum",
  "Titan Score 91",
  // Garantia e cobertura
  "Garantia Exaustiva",
  "Garantia Comprovada",
  "garantir máxima cobertura sem divisão",
  "aumenta suas chances matemáticas",
  "Aumente suas chances",
  // Escopo do produto
  "todas as 9 loterias oficiais",
  "Exportação de bilhetes",
  "Premiações Recentes",
  "Validando integridade de 100% dos concursos",
  "Apostas Prontas & Gestão de Bolão",
  "14.502",
  "CAIXA-API-OK",
  "INTEGRIDADE: 100%",
  // Sincronização e dados ao vivo
  "Sincronização direta Caixa",
  "Dados sincronizados",
  "atualizados em tempo real direto da Caixa",
  "minutos após o sorteio ser homologado",
  "alertas em tempo real",
  // Segurança e suporte não verificados
  "Utilizamos criptografia de ponta a ponta",
  "criptografia de ponta a ponta",
  "Resposta em até 24h",
  "Aceitamos cartões de crédito e débito",
  "Ricardo Silva",
  // Planos e preços
  "Não trabalhamos com plano gratuito",
  "planos por assinatura (mensal e anual)",
  "R$ 397,00",
  "-75% DE DESCONTO",
  "12x de R$ 9,98",
  "Cobrança única de R$ 69,90",
  // Bolão
  "Contrato Blindado",
  "Jogos Atribuidos",
  "para não dividir o prêmio com milhares",
  "para não dividir o prêmio caso seja premiado",
];

describe("alegações proibidas em qualquer tela", () => {
  const sources = userFacingSources();

  it("varre a interface inteira", () => {
    expect(sources.length).toBeGreaterThan(100);
  });

  it.each(PROMESSAS_PROIBIDAS)("não promete %s", (claim) => {
    expect(filesClaiming(sources, claim)).toEqual([]);
  });
});
