import { corsFor } from "../_shared/cors.ts";
import { signupGateResponse } from "../_shared/product-policy.ts";

/** Headers aceitos por esta função (preservados do literal original). */
const ALLOW_HEADERS =
  "authorization, x-client-info, apikey, content-type";

/** CORS por requisição — ver `_shared/cors.ts`. */
const cors = (req?: Request | null) => ({
  ...corsFor(req ?? null, ALLOW_HEADERS),
  // Preservado do literal original: estas funções devolvem JSON sem repetir
  // o Content-Type em cada resposta.
  "Content-Type": "application/json",
});
// Legacy IP-based signup limiter suspended: a shared IP is not an identity,
// and the public check/register endpoints could reserve a slot without a
// completed signup. Keep a compatible no-write response for older clients.
// Re-enable abuse controls only after provider-level rate limits/CAPTCHA and
// legitimate shared-network cases have been tested in staging.

Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST")
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: cors(req) });
  // Política de cadastro por IP suspensa — ver `_shared/product-policy.ts`.
  return new Response(JSON.stringify(signupGateResponse()), { headers: cors(req) });
});
