-- `super_admin` só é concedido, alterado ou removido por outro super_admin.
--
-- MOTIVO
-- As policies de `user_roles` liberavam INSERT/UPDATE/DELETE para o papel
-- `authenticated` sempre que `has_role(auth.uid(), 'admin')` fosse verdade, e
-- `has_role` considera `super_admin` um `admin`. Duas consequências:
--
--   1. Um `admin` podia se promover a `super_admin` — inclusive concedendo a
--      outros — pela própria API do Supabase, sem passar pelo painel.
--   2. Um `admin` podia APAGAR a linha de `user_roles` de um `super_admin`, e
--      com o P0 (que remove o gatilho `protect_super_admin_etcsuporte_roles`)
--      nada mais impedia isso: era um caminho para deixar o sistema sem
--      administrador máximo.
--
-- A interface do painel sempre exibiu a opção "Super Admin" para qualquer
-- administrador (`UserRow.tsx`). A trava passa a ser no banco — a única camada
-- que conta — e a opção também sai da tela para quem não é super_admin.
--
-- O QUE CONTINUA IGUAL
-- `admin` continua gerenciando `admin`, `moderator` e `user`: é para isso que as
-- policies existem. A Edge Function `admin-users` roda com service_role e não é
-- afetada por RLS.
--
-- Depende de `public.is_super_admin(uuid)` e `public.has_role(uuid, app_role)`,
-- redefinidas em 20261216120100 (por isso esta migração vem depois).

-- ── INSERT ───────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Admins can insert roles" ON public.user_roles;
CREATE POLICY "Admins can insert roles"
  ON public.user_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (public.has_role(auth.uid(), 'admin') AND role <> 'super_admin')
  );

-- ── UPDATE ───────────────────────────────────────────────────────────────────
-- `USING` olha a linha antiga; `WITH CHECK`, a nova. É o par que impede a
-- promoção silenciosa: um admin pode tocar a linha, mas não pode deixá-la
-- `super_admin`.
DROP POLICY IF EXISTS "Admins can update roles" ON public.user_roles;
CREATE POLICY "Admins can update roles"
  ON public.user_roles
  FOR UPDATE
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (public.has_role(auth.uid(), 'admin') AND role <> 'super_admin')
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (public.has_role(auth.uid(), 'admin') AND role <> 'super_admin')
  );

-- ── DELETE ───────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Admins can delete roles" ON public.user_roles;
CREATE POLICY "Admins can delete roles"
  ON public.user_roles
  FOR DELETE
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (public.has_role(auth.uid(), 'admin') AND role <> 'super_admin')
  );

-- ── Diagnóstico (não altera dados) ───────────────────────────────────────────
DO $$
DECLARE
  n integer;
BEGIN
  SELECT count(*) INTO n FROM public.user_roles WHERE role = 'super_admin';

  IF n = 0 THEN
    RAISE WARNING 'Nenhum super_admin. Rode garantir-unico-super-admin.sql antes de seguir.';
  ELSIF n > 1 THEN
    RAISE WARNING 'Existem % contas com super_admin. A trava vale a partir de agora, mas as linhas antigas continuam: rode garantir-unico-super-admin.sql.', n;
  ELSE
    RAISE NOTICE 'Uma conta com super_admin, como esperado.';
  END IF;
END $$;
