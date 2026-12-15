/**
 * Destino do usuário ao escolher um plano.
 *
 * PROPRIEDADE PROTEGIDA
 * Escolher um plano leva a pessoa para a página de planos (ou para o login,
 * voltando depois para ela). Nunca inicia cobrança automaticamente: quem decide
 * pagar precisa ver valor, meios de pagamento e termos antes.
 *
 * Extraído do componente para ser testável por comportamento.
 */

export type PlanInterest = "annual" | "lifetime";

/** Caminho de planos que preserva a escolha, para a página destacar o card. */
export function planDestination(planType: PlanInterest): string {
  return `/planos?interest=${planType}`;
}

/** Login que devolve a pessoa ao destino pretendido depois de autenticar. */
export function loginDestination(destination: string): string {
  return `/login?next=${encodeURIComponent(destination)}`;
}

/**
 * Para onde navegar ao escolher um plano.
 *
 * O retorno é só um destino de navegação — não existe aqui nenhuma ação de
 * cobrança, por construção.
 */
export function planSelectionTarget(
  planType: PlanInterest,
  isAuthenticated: boolean,
): { kind: "navigate"; to: string } {
  const destination = planDestination(planType);
  return {
    kind: "navigate",
    to: isAuthenticated ? destination : loginDestination(destination),
  };
}
