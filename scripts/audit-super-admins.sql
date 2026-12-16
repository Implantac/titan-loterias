-- Auditoria de super_admin — SOMENTE LEITURA.
--
-- Rode no SQL Editor do Supabase ANTES e DEPOIS de aplicar
-- 20261216120000_remove_email_based_super_admin.sql.
--
-- Objetivo: descobrir se a falha de e-mail foi explorada. Se `auth.users`
-- tiver mais de uma conta com o endereço da lista, alguém pode ter se
-- cadastrado para obter super_admin.
--
-- Nada aqui altera dados.

-- 1. Quem tem super_admin hoje (o esperado é a conta do proprietário).
SELECT
  ur.user_id,
  u.email,
  u.email_confirmed_at,
  u.created_at  AS conta_criada_em,
  p.plan,
  p.blocked
FROM public.user_roles ur
JOIN auth.users u      ON u.id = ur.user_id
LEFT JOIN public.profiles p ON p.id = ur.user_id
WHERE ur.role = 'super_admin'
ORDER BY u.created_at;

-- 2. O endereço da lista aparece em mais de uma conta? Qualquer linha aqui é
--    sinal de exploração — o gatilho concedia o papel no INSERT, sem verificar
--    o e-mail.
SELECT id, email, email_confirmed_at, created_at
FROM auth.users
WHERE lower(email) = 'etcsuporte889@gmail.com'
ORDER BY created_at;

-- 3. Contas que ganharam papel administrativo sem e-mail confirmado.
--    Cadastro legítimo confirma o e-mail antes de qualquer privilégio.
SELECT u.id, u.email, u.email_confirmed_at, ur.role, ur.user_id
FROM public.user_roles ur
JOIN auth.users u ON u.id = ur.user_id
WHERE ur.role IN ('admin', 'super_admin')
  AND u.email_confirmed_at IS NULL
ORDER BY u.created_at;

-- 4. Quem consegue administrar (após a correção, bloqueado não conta).
SELECT u.email, ur.role, p.blocked
FROM public.user_roles ur
JOIN auth.users u ON u.id = ur.user_id
LEFT JOIN public.profiles p ON p.id = ur.user_id
WHERE ur.role IN ('admin', 'super_admin')
ORDER BY p.blocked DESC, u.email;
