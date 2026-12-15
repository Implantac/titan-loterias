/**
 * Identidade da instância do gerador de jogos.
 *
 * Trocar de modalidade REMONTA o gerador (`key` do React), descartando
 * resultados e seleções da modalidade anterior. Sem isso, jogos de uma
 * modalidade continuam na tela — e no botão de salvar — depois da troca.
 *
 * Fica num módulo próprio para poder ser testado sem importar a página inteira.
 */
export function generatorInstanceKey(lotteryId: string): string {
  return lotteryId;
}
