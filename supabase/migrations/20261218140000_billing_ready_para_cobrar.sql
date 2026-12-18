-- Pronto para cobrar (18/12/2026)
-- 1. service_role (webhook/check-subscription) pode gravar profiles.plan:
--    auth.uid() é nulo nessas chamadas e a função anterior bloqueava tudo
--    que não fosse super admin — pagou e não liberou, com retry infinito.
--    Usuário comum (authenticated) continua bloqueado.
-- 2. billing_alerts: fila consultável de eventos sem vínculo (missing_binding),
--    para não depender de alguém ler log.
CREATE OR REPLACE FUNCTION public.enforce_profile_plan_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF NEW.plan IS DISTINCT FROM OLD.plan
     AND auth.role() IS DISTINCT FROM 'service_role'
     AND session_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_super_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only super admins or service_role can change profile plans';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.enforce_profile_plan_changes() FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.billing_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  event_id text NOT NULL UNIQUE,
  customer_id text,
  plan text,
  payload jsonb,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.billing_alerts IS 'Alertas de billing para reconciliação manual (ex.: plan_sync.missing_binding). Consultar WHERE resolved_at IS NULL.';
ALTER TABLE public.billing_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_alerts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.billing_alerts TO service_role;
CREATE INDEX IF NOT EXISTS idx_billing_alerts_unresolved
  ON public.billing_alerts (created_at DESC) WHERE resolved_at IS NULL;
