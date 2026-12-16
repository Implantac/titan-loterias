-- Corrige o drift de check_phone_exists: em producao a funcao esta SECURITY
-- INVOKER (a migracao 20260327205544 a descreve como SECURITY DEFINER, mas o
-- objeto real nao e). Depois que a migracao 20261216120400 devolveu EXECUTE a
-- anon, o RPC passou a executar e morrer com "permission denied for table
-- profiles" — o visitante anon nao le a tabela, porque a funcao herda a
-- identidade dele. Efeito pratico: cadastro impossivel.
--
-- Recriar a funcao com a definicao exata do repositorio resolve de forma
-- idempotente, tambem em bancos onde o drift nao aconteceu. O GRANT e
-- reaplicado (idempotente). search_path fica fixado em public, como na
-- definicao original.
--
-- Reversao: recriar a funcao como SECURITY INVOKER (nao recomendado).

CREATE OR REPLACE FUNCTION public.check_phone_exists(_phone text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE phone_number = _phone
  )
$$;

GRANT EXECUTE ON FUNCTION public.check_phone_exists(text)
  TO anon, authenticated, service_role;

-- Diagnostico: emite o estado final (nao altera dados).
DO $$
DECLARE
  e_definer boolean;
  tem_anon boolean;
BEGIN
  SELECT prosecdef INTO e_definer
    FROM pg_proc
   WHERE oid = 'public.check_phone_exists(text)'::regprocedure;

  SELECT has_function_privilege('anon', 'public.check_phone_exists(text)', 'EXECUTE')
    INTO tem_anon;

  IF e_definer AND tem_anon THEN
    RAISE NOTICE 'OK: check_phone_exists DEFINER com EXECUTE para anon.';
  ELSE
    RAISE WARNING 'FALHOU: definer=%, anon=%.', e_definer, tem_anon;
  END IF;
END $$;
