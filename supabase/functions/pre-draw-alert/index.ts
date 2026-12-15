// The historical cron assumed every day at 19:00 BRT was a draw and sent a
// fabricated "2h" warning with a statistical pressure claim. No verified
// upcoming schedule exists in this dataset. Fail closed rather than notify
// users about a draw that may not be scheduled. Keep the service-key gate so
// public callers cannot probe or trigger future versions of this endpoint.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { isServiceRequest } from "../_shared/service-auth.ts";
import { corsFor } from "../_shared/cors.ts";
import { preDrawAlertResponse } from "../_shared/product-policy.ts";

/** Headers aceitos por esta função (preservados do literal original). */
const ALLOW_HEADERS =
  "authorization, x-client-info, apikey, content-type, x-service-key";

/** CORS por requisição — ver `_shared/cors.ts`. */
const cors = (req?: Request | null) => ({
  ...corsFor(req ?? null, ALLOW_HEADERS),
  // Preservado do literal original: estas funções devolvem JSON sem repetir
  // o Content-Type em cada resposta.
  "Content-Type": "application/json",
});


serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST" || !isServiceRequest(req)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors(req) });
  }
  // Scheduled invocations succeed without sending anything; there is no
  // trustworthy next-draw timestamp to compare against the clock.
  return new Response(JSON.stringify({ ...preDrawAlertResponse(),
    reason: "verified_upcoming_draw_schedule_unavailable" }), { headers: cors(req) });
});
