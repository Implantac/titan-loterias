-- Remove a concessão de super_admin por endereço de e-mail.
--
-- VULNERABILIDADE CORRIGIDA
-- `handle_new_user()` concedia `super_admin`, plano `lifetime` e desbloqueio a
-- qualquer conta criada com o e-mail `etcsuporte889@gmail.com`. O gatilho roda
-- no INSERT em `auth.users`, ou seja, ANTES de qualquer verificação de e-mail:
-- quem se cadastrasse com esse endereço obtinha privilégio máximo.
--
-- Agravantes que também saem aqui:
--   * `prevent_full_access_role_downgrade()` e `enforce_full_access_profile()`
--     impediam rebaixar/bloquear a conta — o código resistia à própria correção;
--   * `protect_super_admin_etcsuporte()` protegia perfis e papéis por e-mail;
--   * `is_full_access_email(text)` era executável por `authenticated`, o que
--     permitia descobrir quais endereços estão na lista.
--
-- O QUE NÃO É FEITO AQUI
-- Nenhum `user_roles` é apagado. Se a conta do proprietário já tem `super_admin`
-- (concedido pelas migrations antigas), ela mantém o acesso — a diferença é que
-- o privilégio passa a ser um dado explícito na tabela, não um efeito colateral
-- do endereço de e-mail. O bloco de diagnóstico no fim avisa se houver mais de
-- uma conta com `super_admin`, o que indicaria exploração.
--
-- Histórico de migrations é imutável: esta é a correção, não uma edição das
-- anteriores.

-- 1. Gatilhos que protegiam a conta por e-mail.
DROP TRIGGER IF EXISTS enforce_full_access_profile_on_profiles ON public.profiles;
DROP TRIGGER IF EXISTS prevent_full_access_profile_delete_trg ON public.profiles;
DROP TRIGGER IF EXISTS protect_super_admin_etcsuporte_profiles ON public.profiles;
DROP TRIGGER IF EXISTS protect_super_admin_etcsuporte_roles ON public.user_roles;
DROP TRIGGER IF EXISTS prevent_full_access_role_delete_on_user_roles ON public.user_roles;
DROP TRIGGER IF EXISTS prevent_full_access_role_update_on_user_roles ON public.user_roles;
DROP TRIGGER IF EXISTS prevent_full_access_role_insert_on_user_roles ON public.user_roles;

-- 2. Cadastro sem nenhum caminho por e-mail.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, plan, blocked)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    'free',
    false
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name,
    updated_at = now();

  RETURN NEW;
END;
$$;

-- 3. Funções da maquinaria por e-mail. A ordem importa: só depois de removidos
--    os gatilhos e a referência dentro de `handle_new_user`.
DROP FUNCTION IF EXISTS public.enforce_full_access_profile();
DROP FUNCTION IF EXISTS public.prevent_full_access_role_downgrade();
DROP FUNCTION IF EXISTS public.prevent_full_access_profile_delete();
DROP FUNCTION IF EXISTS public.protect_super_admin_etcsuporte();
DROP FUNCTION IF EXISTS public.is_full_access_email(text);

-- 4. Diagnóstico: mais de um super_admin é sinal de exploração da falha acima.
DO $$
DECLARE
  super_admins integer;
BEGIN
  SELECT COUNT(*) INTO super_admins
    FROM public.user_roles
   WHERE role = 'super_admin'::public.app_role;

  IF super_admins = 0 THEN
    RAISE WARNING 'Nenhuma conta com super_admin. Verifique se a conta do proprietário ficou sem acesso.';
  ELSIF super_admins > 1 THEN
    RAISE WARNING 'Existem % contas com super_admin. Investigue (scripts/audit-super-admins.sql): a falha de e-mail pode ter sido explorada.', super_admins;
  ELSE
    RAISE NOTICE 'Uma conta com super_admin, como esperado.';
  END IF;
END $$;
