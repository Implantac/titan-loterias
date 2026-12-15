/**
 * Vínculo entre perfil e cliente do Stripe.
 *
 * REGRA DE NEGÓCIO PROTEGIDA
 * O cliente do Stripe é resolvido SEMPRE por `profiles.stripe_customer_id` do
 * usuário autenticado — nunca por busca de e-mail. Buscar por e-mail permitia
 * que alguém herdasse a assinatura/pagamentos de outra pessoa apenas usando o
 * mesmo endereço no cadastro.
 *
 * A garantia é estrutural: nenhuma função daqui aceita e-mail como entrada de
 * busca. E-mail só aparece na CRIAÇÃO de um cliente novo, como atributo.
 */

export interface ProfileWithCustomer {
  stripe_customer_id?: string | null;
}

/** Cliente já vinculado ao perfil, ou `null` quando não há vínculo. */
export function customerIdFromProfile(
  profile: ProfileWithCustomer | null | undefined,
): string | null {
  const id = profile?.stripe_customer_id;
  if (typeof id !== "string") return null;
  return id.trim() === "" ? null : id;
}

/** Só cria cliente novo quando o perfil ainda não tem um. */
export function needsCustomerCreation(
  profile: ProfileWithCustomer | null | undefined,
): boolean {
  return customerIdFromProfile(profile) === null;
}

/**
 * Confirma que a gravação do vínculo realmente pegou. O `update` condicional
 * pode afetar zero linhas sem erro; sem esta checagem o checkout seguiria
 * cobrando um cliente que não está vinculado a ninguém.
 */
export function isBindingConfirmed(
  storedCustomerId: string | null | undefined,
  expectedCustomerId: string,
): boolean {
  return storedCustomerId === expectedCustomerId;
}
