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

/**
 * Coluna usada para achar o perfil a partir de um evento do Stripe.
 *
 * É SEMPRE o customer id. O e-mail do Stripe é um dado mutável e controlado
 * pelo pagador: usá-lo como chave atribuiria plano pago à conta errada.
 */
export const PROFILE_LOOKUP_COLUMN = "stripe_customer_id" as const;

export function profileLookupByCustomer(customerId: string): {
  column: typeof PROFILE_LOOKUP_COLUMN;
  value: string;
} {
  return { column: PROFILE_LOOKUP_COLUMN, value: customerId };
}

/**
 * O update por customer id tem de afetar EXATAMENTE uma linha. Zero significa
 * que não há vínculo (o evento precisa de reconciliação manual); mais de uma
 * significa customer duplicado entre perfis — em nenhum dos casos o plano pode
 * ser aplicado em silêncio.
 */
export function isUniqueBinding(affectedRows: number | null | undefined): boolean {
  return affectedRows === 1;
}
