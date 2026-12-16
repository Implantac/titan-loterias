-- Endurecimento de RLS, limite de jogos salvos e dados de compartilhamento.
--
-- Corrige quatro achados de segurança verificados no código:
--
-- 1. ENUMERAÇÃO DE CONTAS. `has_role(uuid, role)`, `is_super_admin(uuid)` e
--    `is_blocked(uuid)` recebem um uuid arbitrário e estavam liberadas para
--    `authenticated`. Qualquer pessoa logada podia descobrir papel, status de
--    bloqueio e se outra conta é super_admin, chamando as RPCs direto.
--    Correção: dentro do contexto de usuário final, essas funções só respondem
--    sobre o próprio chamador. Com `auth.uid()` nulo (service_role, rotinas
--    internas, Edge Functions) o comportamento continua livre, que é o que as
--    policies precisam.
--
-- 2. ADMIN BLOQUEADO CONTINUA ADMIN. As policies testam
--    `has_role(auth.uid(), 'admin')` sem olhar `blocked`, então bloquear um
--    administrador não tirava o acesso aos perfis. A verificação entra dentro de
--    `has_role`, num único lugar, em vez de reescrever dezenas de policies.
--
-- 3. LIMITE DE JOGOS SALVOS SÓ NO CLIENTE. `useSavedBets` recusa o 4º jogo no
--    plano gratuito, mas nada no banco impedia gravar sem limite via API.
--    Correção: gatilho que conta por (user_id, lottery_id) e usa o plano real.
--
-- 4. SCORE INVENTADO NO COMPARTILHAMENTO. `closing_history.score` e
--    `validation` são jsonb enviados pelo cliente, e `get_shared_closing`
--    devolvia a linha inteira para `anon` — quem compartilha escolhia o
--    desempenho que os outros leriam. Os dois campos passam a sair vazios no
--    link público; a verificação continua disponível para o dono, na própria
--    sessão.
--
-- Também remove a policy que permitia LISTAR o bucket `avatars` (bucket público
-- continua servindo arquivo por URL; listar nomes não era necessário).

-- ── 1 e 2. Helpers de RLS ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND (
        role = _role
        OR (_role = 'admin'::public.app_role AND role = 'super_admin'::public.app_role)
      )
  )
  -- Enumeração: só o próprio usuário pode consultar o seu papel.
  AND (auth.uid() IS NULL OR auth.uid() = _user_id)
  -- Conta bloqueada não exerce papel administrativo.
  AND NOT (
    _role IN ('admin'::public.app_role, 'super_admin'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = _user_id AND p.blocked = true
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'super_admin'::public.app_role);
$$;

CREATE OR REPLACE FUNCTION public.is_blocked(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = _user_id AND p.blocked = true
  )
  AND (auth.uid() IS NULL OR auth.uid() = _user_id);
$$;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_super_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_blocked(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_super_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_blocked(uuid) TO authenticated, service_role;

-- ── 3. Limite de jogos salvos por plano ────────────────────────────────────
-- Espelha src/features/auth/constants/index.ts (free: 3 por modalidade;
-- premium, professional e lifetime: ilimitado).
CREATE OR REPLACE FUNCTION public.enforce_saved_bets_plan_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan public.profiles.plan%TYPE;
  v_limit integer;
  v_count integer;
BEGIN
  -- Sem JWT (service_role, importação, rotina interna) não há plano a aplicar.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT p.plan INTO v_plan FROM public.profiles p WHERE p.id = NEW.user_id;

  v_limit := CASE
    WHEN v_plan IN ('premium', 'professional', 'lifetime') THEN NULL
    ELSE 3
  END;

  IF v_limit IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO v_count
    FROM public.saved_bets b
   WHERE b.user_id = NEW.user_id
     AND b.lottery_id = NEW.lottery_id;

  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'Limite de % jogos salvos por modalidade no plano atual.', v_limit
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_saved_bets_plan_limit_trg ON public.saved_bets;
CREATE TRIGGER enforce_saved_bets_plan_limit_trg
BEFORE INSERT ON public.saved_bets
FOR EACH ROW
EXECUTE FUNCTION public.enforce_saved_bets_plan_limit();

-- ── 4. Compartilhamento sem score inventado ────────────────────────────────
-- `jsonb_populate_record` preserva a assinatura (SETOF public.closing_history)
-- sem depender da ordem das colunas, que já mudou por ALTER TABLE.
CREATE OR REPLACE FUNCTION public.get_shared_closing(_share_id text)
RETURNS SETOF public.closing_history
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_populate_record(
           h,
           jsonb_build_object('score', '{}'::jsonb, 'validation', '{}'::jsonb)
         )
    FROM public.closing_history h
   WHERE h.share_id IS NOT NULL
     AND h.share_id = _share_id
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_shared_closing(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_closing(text) TO anon, authenticated, service_role;

-- ── 5. Bucket avatars: sem listagem ────────────────────────────────────────
-- Bucket é público e continua servindo arquivo por URL; a policy de SELECT
-- permitia também enumerar os nomes.
DROP POLICY IF EXISTS "Public read access for avatars" ON storage.objects;
DROP POLICY IF EXISTS "Public can view avatars" ON storage.objects;
