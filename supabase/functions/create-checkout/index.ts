import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { requireUserAuth, CORS_ALLOW_HEADERS } from "../_shared/auth.ts";
import { corsFor } from "../_shared/cors.ts";
import { PLAN_PRICES, allowedOrigin } from "../_shared/billing.ts";
import { checkoutPaymentMethodTypes } from "../_shared/checkout-methods.ts";
import { customerIdFromProfile, needsCustomerCreation, isBindingConfirmed } from "../_shared/billing-customer.ts";

/** CORS por requisição — ver `_shared/cors.ts`. */
const cors = (req?: Request | null) => corsFor(req ?? null, CORS_ALLOW_HEADERS);

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors(req) });
  }

  const auth = await requireUserAuth(req);
  if (auth instanceof Response) return auth;

  if (!auth.email) {
    return new Response(
      JSON.stringify({ error: "Conta sem e-mail associado. Adicione um e-mail no seu perfil para gerenciar o plano." }),
      { status: 400, headers: { ...cors(req), "Content-Type": "application/json" } },
    );
  }

  try {
    if (auth.isSuperAdmin || auth.plan === "lifetime") {
      return new Response(JSON.stringify({ plan: "lifetime", subscribed: true, url: null }), {
        headers: { ...cors(req), "Content-Type": "application/json" },
        status: 200,
      });
    }

    const { planId } = await req.json();
    const planConfig = PLAN_PRICES[planId];
    if (!planConfig) throw new Error(`Invalid plan: ${planId}`);

    const origin = allowedOrigin(req.headers.get("origin"));

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    // A customer lookup by email can select a different account. Binding must
    // exist in the authenticated profile before any payment session is issued.
    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("stripe_customer_id").eq("id", auth.userId).single();
    if (profileError || !profile) throw new Error("Billing binding unavailable");
    let customerId = customerIdFromProfile(profile);
    if (needsCustomerCreation(profile)) {
      // O e-mail entra apenas como ATRIBUTO do cliente novo; nunca como busca.
      const customer = await stripe.customers.create({ email: auth.email, metadata: { user_id: auth.userId } },
        { idempotencyKey: `titan-customer-${auth.userId}` });
      const { data: bound, error: bindError } = await admin.from("profiles")
        .update({ stripe_customer_id: customer.id }).eq("id", auth.userId)
        .is("stripe_customer_id", null).select("stripe_customer_id").single();
      // O update condicional pode afetar zero linhas sem erro: confirme o vínculo.
      if (bindError || !isBindingConfirmed(bound?.stripe_customer_id, customer.id))
        throw new Error("Could not bind Stripe customer to account");
      customerId = customer.id;
    }
    if (!customerId) throw new Error("Could not bind Stripe customer to account");

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      line_items: [{ price: planConfig.price_id, quantity: 1 }],
      mode: planConfig.mode,
      payment_method_types: checkoutPaymentMethodTypes(planConfig.mode),
      success_url: `${origin}/payment-success?plan=${planId}`,
      cancel_url: `${origin}/planos`,
      metadata: { user_id: auth.userId, plan_id: planId },
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...cors(req), "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    console.error("create-checkout error:", error);
    // Diagnóstico observável sem dashboard: o chamador autenticado recebe o
    // motivo mapeado na própria resposta (o front mostra a mensagem amigável;
    // `detail` serve para diagnóstico). Nenhum segredo compõe essas mensagens —
    // o Stripe nunca devolve a chave em erro, e IDs de preço não são sensíveis.
    const mapeado =
      raw.includes("Invalid API Key") || raw.includes("authenticator")
        ? "Configuração de pagamento inválida: STRIPE_SECRET_KEY ausente ou incorreta no servidor."
        : raw.includes("No such price")
          ? "Preço não encontrado na conta Stripe do servidor (price_id inválido para o modo ativo)."
          : raw.includes("Billing binding unavailable") || raw.includes("bind Stripe")
            ? "Não foi possível vincular o cliente de cobrança à conta. Tente novamente."
            : raw.includes("Invalid plan")
              ? "Plano inválido para compra."
              : "Unable to create checkout session";
    return new Response(JSON.stringify({ error: mapeado, detail: raw }), {
      headers: { ...cors(req), "Content-Type": "application/json" },
      status: 500,
    });
  }
});
