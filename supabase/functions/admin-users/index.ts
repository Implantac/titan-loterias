import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireUserAuth, CORS_ALLOW_HEADERS, forbidden } from "../_shared/auth.ts";
import { corsFor } from "../_shared/cors.ts";
import { canManageAdministrativeTarget } from "../_shared/admin-target.ts";

/** CORS por requisição — ver `_shared/cors.ts`. */
const cors = (req?: Request | null) => corsFor(req ?? null, CORS_ALLOW_HEADERS);

/** Fábrica do helper de resposta JSON, para fechar sobre o `req` do handler. */
const makeJson = (req: Request | null) => (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), "Content-Type": "application/json" },
  });

const VALID_PLANS = ["free", "premium", "professional", "lifetime"];
const VALID_ROLES = ["user", "moderator", "admin", "super_admin"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  const json = makeJson(req);

  try {
    const auth = await requireUserAuth(req, { requireAdmin: true });
    if (auth instanceof Response) return auth;

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");

    const logAction = async (act: string, targetUserId: string | null, details: unknown) => {
      const { error } = await admin.from("admin_audit_logs").insert({
        admin_id: auth.userId,
        action: act,
        target_user_id: targetUserId,
        details: details as never,
      });
      if (error) throw new Error("Não foi possível registrar a operação administrativa");
    };

    if (action === "create") {
      const email = String(body?.email ?? "").trim().toLowerCase();
      const password = String(body?.password ?? "");
      const fullName = String(body?.full_name ?? "").trim();
      const phone = body?.phone_number ? String(body.phone_number).trim() : null;
      const plan = VALID_PLANS.includes(body?.plan) ? body.plan : "lifetime";
      const role = VALID_ROLES.includes(body?.role) ? body.role : "user";

      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 255) {
        return json({ error: "E-mail inválido" }, 400);
      }
      if (password.length < 8 || password.length > 72) {
        return json({ error: "A senha deve ter entre 8 e 72 caracteres" }, 400);
      }
      if (fullName.length > 120) return json({ error: "Nome muito longo" }, 400);
      if (!canManageAdministrativeTarget(auth.isSuperAdmin, [role])) {
        return forbidden("Somente Super Admin pode criar contas administrativas", req);
      }

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, phone_number: phone },
      });
      if (createErr || !created?.user) {
        return json({ error: createErr?.message ?? "Falha ao criar usuário" }, 400);
      }

      const uid = created.user.id;

      const { data: profile, error: profileError } = await admin.from("profiles").update({
        full_name: fullName || null,
        phone_number: phone,
        plan,
      }).eq("id", uid).select("id").single();

      if (profileError || !profile) {
        const { error: cleanupError } = await admin.auth.admin.deleteUser(uid);
        return json({ error: cleanupError ? "Conta criada parcialmente. Contate o suporte antes de tentar novamente." : "Falha ao configurar a conta. Tente novamente." }, 500);
      }

      if (role !== "user") {
        const { error: roleError } = await admin.from("user_roles").insert({ user_id: uid, role });
        if (roleError) {
          const { error: cleanupError } = await admin.auth.admin.deleteUser(uid);
          return json({ error: cleanupError ? "Conta criada parcialmente. Contate o suporte antes de tentar novamente." : "Falha ao configurar permissões. Tente novamente." }, 500);
        }
      }

      await logAction("user_created", uid, { email, plan, role });
      return json({ success: true, user_id: uid });
    }

    if (action === "reset_password") {
      const userId = String(body?.user_id ?? "");
      const password = String(body?.password ?? "");
      if (!userId) return json({ error: "user_id obrigatório" }, 400);
      if (password.length < 8 || password.length > 72) {
        return json({ error: "A senha deve ter entre 8 e 72 caracteres" }, 400);
      }

      const { data: roles, error: rolesError } = await admin.from("user_roles").select("role").eq("user_id", userId);
      if (rolesError) return json({ error: "Não foi possível verificar as permissões da conta" }, 500);
      if (!canManageAdministrativeTarget(auth.isSuperAdmin, (roles ?? []).map(row => row.role))) {
        return forbidden("Somente Super Admin pode redefinir senhas administrativas", req);
      }
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) return json({ error: error.message }, 400);

      await logAction("password_reset_by_admin", userId, {});
      return json({ success: true });
    }

    if (action === "delete") {
      if (!auth.isSuperAdmin) return forbidden("Somente Super Admin pode excluir contas", req);
      const userId = String(body?.user_id ?? "");
      if (!userId) return json({ error: "user_id obrigatório" }, 400);
      if (userId === auth.userId) return json({ error: "Você não pode excluir sua própria conta" }, 400);

      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) return json({ error: error.message }, 400);

      await logAction("user_deleted", userId, {});
      return json({ success: true });
    }

    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erro inesperado" }, 500);
  }
});
