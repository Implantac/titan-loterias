import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { getSupabaseAdmin } from "../_shared/ai-cache.ts";
import { requireUserAuth } from "../_shared/auth.ts";
import { corsFor } from "../_shared/cors.ts";

/** Headers aceitos por esta função (preservados do literal original). */
const ALLOW_HEADERS =
  "authorization, x-client-info, apikey, content-type";

/** CORS por requisição — ver `_shared/cors.ts`. */
const cors = (req?: Request | null) => corsFor(req ?? null, ALLOW_HEADERS);


serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors(req) });
  }

  try {
    const auth = await requireUserAuth(req, { requireAdmin: true });
    if (auth instanceof Response) return auth;

    const supabase = await getSupabaseAdmin();

    const { data, error } = await supabase
      .from("ai_analysis_cache")
      .delete()
      .lt("expires_at", new Date().toISOString())
      .select("id");

    if (error) throw error;

    const deleted = data?.length || 0;
    console.log(`Cleanup: removed ${deleted} expired cache entries`);

    return new Response(
      JSON.stringify({ success: true, deleted }),
      { headers: { ...cors(req), "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("Cache cleanup error:", e);
    return new Response(
      JSON.stringify({ success: false, error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...cors(req), "Content-Type": "application/json" } }
    );
  }
});
