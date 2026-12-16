/**
 * Traduz mensagens de erro de autenticação do GoTrue/Supabase para o usuário.
 *
 * O provedor responde em inglês e com vocabulário interno ("Invalid login
 * credentials"). O teste de ponta a ponta de 15/12/2026 flagrou esse texto cru
 * num toast em português. Aqui a mensagem vira orientação; o código real segue
 * sendo logado no console pelo chamador.
 */
const MAPEAMENTO: Array<[string, string]> = [
  ["invalid login credentials", "E-mail ou senha inválidos."],
  [
    "email not confirmed",
    "Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada e a pasta de spam.",
  ],
  [
    "user already registered",
    "Este e-mail já está cadastrado. Tente entrar ou recuperar a senha.",
  ],
  ["password should be at least", "A senha deve ter no mínimo 8 caracteres."],
  ["weak password", "A senha deve ter no mínimo 8 caracteres."],
  ["signup is disabled", "O cadastro está temporariamente desativado. Fale com o suporte."],
  ["rate limit", "Muitas tentativas. Aguarde alguns instantes e tente novamente."],
  ["security purposes", "Muitas tentativas. Aguarde alguns instantes e tente novamente."],
  [
    "captcha",
    "Não foi possível validar a segurança da requisição. Recarregue a página e tente novamente.",
  ],
];

export function mapAuthError(message?: string | null): string {
  const bruto = (message ?? "").toLowerCase();
  for (const [chave, texto] of MAPEAMENTO) {
    if (bruto.includes(chave)) return texto;
  }
  return "Não foi possível concluir a ação. Tente novamente ou fale com o suporte.";
}
