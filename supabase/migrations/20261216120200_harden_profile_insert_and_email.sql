-- Fecha duas brechas residuais no caminho "plano pago / identidade" de `profiles`.
--
-- CONTEXTO
-- O relatório que originou esta revisão apontava que qualquer pessoa poderia usar
-- o benefício de outra: criar conta com o e-mail da vítima, a função de billing
-- achar o cliente do Stripe por esse e-mail e gravar o plano pago no perfil do
-- atacante. Esse caminho NÃO existe mais: `check-subscription` resolve o cliente
-- por `profiles.stripe_customer_id` (`_shared/billing-customer.ts`), e o vínculo
-- é protegido pelo gatilho `protect_stripe_customer_binding`. O trecho citado no
-- relatório está em `read-create-play-main/`, código legado que não é publicado.
--
-- O que sobrou, e é fechado aqui:
--
-- 1. PLANO NO INSERT. `profiles.plan` só era defendido em UPDATE: a policy
--    restritiva "Only super admins can change profile plans" é `FOR UPDATE` e o
--    gatilho `enforce_profile_plan_changes_trg` é `BEFORE UPDATE`. A policy
--    permissiva "Users can insert own profile" permite `INTO public.profiles`
--    sem nenhuma checagem de plano — ou seja, uma conta sem linha em `profiles`
--    (cadastro cujo gatilho falhou, conta antiga anterior ao `handle_new_user`)
--    podia se inserir com `plan = 'lifetime'` e passar a ter acesso pago sem
--    pagar. A defesa passa a existir também no INSERT.
--
-- 2. E-MAIL DO PERFIL. `profiles.email` é editável pelo próprio dono. Nada de
--    autorização depende dele desde que a maquinaria por e-mail saiu (P0), mas
--    ele é o que o painel administrativo mostra e o que o suporte usa para
--    identificar a conta: trocá-lo fazia o perfil se passar por outro cliente.
--    O valor passa a ser sincronizado com `auth.users`, e divergência (tentativa
--    de falsificar) é recusada. O `handle_new_user` continua livre, porque roda
--    como owner da tabela, não como `authenticated`.
--
-- Nenhuma linha existente é alterada por esta migração.

-- ── 1. Plano pago não pode nascer em um INSERT do próprio cliente ───────────
DROP POLICY IF EXISTS "Only super admins can set paid plan on insert" ON public.profiles;

CREATE POLICY "Only super admins can set paid plan on insert"
  ON public.profiles
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (plan = 'free' AND blocked = false)
    OR public.is_super_admin(auth.uid())
  );

-- ── 2. `profiles.email` acompanha `auth.users`, não o cliente ───────────────
CREATE OR REPLACE FUNCTION public.protect_profile_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Só o caminho de cliente final é restringido: owner/service_role (cadastro,
  -- webhook, rotinas de administração) passa direto.
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    RETURN NEW;
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email
     AND NEW.email IS DISTINCT FROM (
       SELECT u.email FROM auth.users u WHERE u.id = NEW.id
     ) THEN
    RAISE EXCEPTION 'O e-mail do perfil é definido pelo cadastro e não pode ser alterado por esta via';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_email_on_profiles ON public.profiles;
CREATE TRIGGER protect_profile_email_on_profiles
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_email();

REVOKE ALL ON FUNCTION public.protect_profile_email() FROM PUBLIC;
