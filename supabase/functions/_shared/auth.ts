import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsFor } from "./cors.ts";

export interface AuthResult {
  userId: string;
  email: string | null;
  plan: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}

/**
 * Headers que o cliente Supabase envia. Fica aqui (e não em `_shared/cors.ts`)
 * porque é específico destas funções.
 */
export const CORS_ALLOW_HEADERS =
  "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version";

/**
 * `req` é opcional apenas para não quebrar chamadores antigos; SEM ele a resposta
 * sai sem `Access-Control-Allow-Origin` quando `ALLOWED_ORIGINS` está
 * configurado — e aí o navegador mostra erro de CORS em vez do 401/403 real.
 * Passe sempre a requisição.
 */
export function unauthorized(message = "Unauthorized", req?: Request) {
  return new Response(JSON.stringify({ error: message }), {
    status: 401,
    headers: { ...corsFor(req ?? null, CORS_ALLOW_HEADERS), "Content-Type": "application/json" },
  });
}

export function forbidden(message = "Forbidden", req?: Request) {
  return new Response(JSON.stringify({ error: message }), {
    status: 403,
    headers: { ...corsFor(req ?? null, CORS_ALLOW_HEADERS), "Content-Type": "application/json" },
  });
}

/**
 * Verifies the JWT from the request and optionally checks plan/admin gating.
 * Returns a Response on failure (caller should return it directly) or AuthResult on success.
 *
 * Privileged status (admin/super_admin) and plan MUST come from the database
 * (user_roles + profiles). No hardcoded e-mails / backdoors.
 */
export async function requireUserAuth(
  req: Request,
  opts: { requireAdmin?: boolean; allowedPlans?: string[] } = {}
): Promise<AuthResult | Response> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return unauthorized("Missing authorization", req);

  const token = authHeader.replace("Bearer ", "");
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData?.user) return unauthorized("Invalid token", req);

  const userId = userData.user.id;
  const email = userData.user.email ?? null;

  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("plan, blocked").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);

  if (profile?.blocked) return forbidden("Account suspended", req);

  const roleList = (roles ?? []).map((r: any) => r.role as string);
  const isSuperAdmin = roleList.includes("super_admin");
  const isAdmin = roleList.includes("admin") || isSuperAdmin;
  const plan = profile?.plan ?? "free";

  if (opts.requireAdmin && !isAdmin) return forbidden("Admin only", req);

  if (opts.allowedPlans && !isAdmin && !opts.allowedPlans.includes(plan)) {
    return forbidden("Plan upgrade required", req);
  }

  return { userId, email, plan, isAdmin, isSuperAdmin };
}
