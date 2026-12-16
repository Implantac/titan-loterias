-- Devolve ao cadastro a permissão de conferir o telefone.
--
-- PROBLEMA ENCONTRADO EM TESTE DE PONTA A PONTA (site publicado, 16/12/2026)
-- A migração 20260819202052 rodou
--     REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
--     REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon;
-- e re-concedeu execução só para as funções que lembrou. `check_phone_exists`
-- não estava nessa lista — e é justamente a que a tela de cadastro chama ANTES
-- de existir sessão (o usuário ainda é anon).
--
-- Resultado em produção: toda tentativa de criar conta morre em
--     "Não foi possível verificar o telefone — Nenhuma conta foi criada."
-- com HTTP 401 / código 42501 (`permission denied for function
-- check_phone_exists`). O fluxo nunca chega a chamar `auth.signUp`.
-- Nenhuma conta nova entra desde 19/08/2026.
--
-- O QUE ESTA MIGRAÇÃO FAZ
-- Re-concede EXECUTE a `anon` (e a `authenticated`, por simetria). É a menor
-- mudança capaz de destravar o cadastro sem tocar em front-end.
--
-- TRADE-OFF CONHECIDO
-- A função responde apenas "sim/não" para um telefone exato: permite confirmar
-- se um número específico já tem conta. É o mesmo tipo de exposição que
-- `get_shared_closing` já aceita para `anon`, e o espaço de busca é o de
-- telefones brasileiros (DDD + 8/9 dígitos). Ficar sem cadastro custa mais.
--
-- SOLUÇÃO DEFINITIVA (próximo passo, não incluído aqui)
-- Mover a checagem para a Edge Function `signup-guard`, que hoje é um no-op:
-- ela roda com service_role, pode conferir telefone e aplicar limite por IP
-- sem expor RPC nenhuma ao anon. Enquanto isso não acontece, esta concessão é o
-- que mantém o funil de entrada aberto.
--
-- Reversão: REVOKE EXECUTE ON FUNCTION public.check_phone_exists(text) FROM anon, authenticated;

GRANT EXECUTE ON FUNCTION public.check_phone_exists(text)
  TO anon, authenticated, service_role;

-- Diagnóstico: confirma que a concessão pegou (não altera dados).
DO $$
DECLARE
  tem_anon boolean;
BEGIN
  SELECT has_function_privilege('anon', 'public.check_phone_exists(text)', 'EXECUTE')
    INTO tem_anon;

  IF tem_anon THEN
    RAISE NOTICE 'OK: anon pode executar check_phone_exists — cadastro destravado.';
  ELSE
    RAISE WARNING 'FALHOU: anon continua sem EXECUTE em check_phone_exists. O cadastro segue impossível.';
  END IF;
END $$;
