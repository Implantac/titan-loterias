/**
 * Decisões de produto que estão SUSPENSAS de propósito.
 *
 * Estas políticas nasceram de decisões do proprietário e já foram revertidas sem
 * querer mais de uma vez. Concentrá-las aqui — e testá-las por comportamento —
 * evita que alguém "reative" o recurso mexendo só na resposta HTTP.
 *
 * Não lê `Deno.env`: importável no ambiente de teste.
 */

/**
 * Limite de cadastro por IP: SUSPENSO.
 *
 * Motivo: IP compartilhado não identifica pessoa (rede móvel, escola, empresa).
 * O endpoint público antigo ainda conseguia reservar uma vaga sem cadastro
 * concluído. Só reative depois de limite por provedor/CAPTCHA e de testar os
 * casos legítimos de rede compartilhada em homologação.
 */
export const SIGNUP_IP_POLICY = {
  suspended: true,
} as const;

/** Resposta do `signup-guard`: compatível com clientes antigos e sem escrita. */
export function signupGateResponse(): { allowed: boolean; suspended: boolean } {
  return { allowed: true, suspended: SIGNUP_IP_POLICY.suspended };
}

/**
 * Aviso pré-sorteio (T-2h): SUSPENSO.
 *
 * Motivo: não há horário oficial futuro verificável. Avisar "o sorteio é às X"
 * com horário presumido cria expectativa falsa sobre o momento da aposta.
 */
export const PRE_DRAW_ALERT_POLICY = {
  suspended: true,
  notified: 0,
} as const;

/** Resposta do `pre-draw-alert`: não notifica ninguém. */
export function preDrawAlertResponse(): {
  success: boolean;
  notified: number;
  suspended: boolean;
} {
  return {
    success: true,
    notified: PRE_DRAW_ALERT_POLICY.notified,
    suspended: PRE_DRAW_ALERT_POLICY.suspended,
  };
}
