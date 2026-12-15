import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { requireUserAuth, CORS_ALLOW_HEADERS } from "../_shared/auth.ts";
import { corsFor } from "../_shared/cors.ts";
import { PRODUCT_TO_PLAN, LIFETIME_PRICE_ID, PLAN_RANK } from "../_shared/billing.ts";
import { customerIdFromProfile } from "../_shared/billing-customer.ts";
import { persistOrThrow } from "../_shared/billing-guard.ts";
import {
  bestActiveSubscription,
  resolveCustomerPlan,
  isPaidOneTimeCheckout,
  lineItemsContainLifetime,
  type BillingCatalog,
} from "../_shared/plan-detection.ts";

/** CORS por requisição — ver `_shared/cors.ts`. */
const cors = (req?: Request | null) => corsFor(req ?? null, CORS_ALLOW_HEADERS);

/** Catálogo do Stripe injetado na detecção de plano (ver `_shared/plan-detection.ts`). */
const BILLING_CATALOG: BillingCatalog = {
  productToPlan: PRODUCT_TO_PLAN,
  planRank: PLAN_RANK,
  lifetimePriceId: LIFETIME_PRICE_ID,
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors(req) });
  }

  const auth = await requireUserAuth(req);
  if (auth instanceof Response) return auth;

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  if (!auth.email) {
    return new Response(
      JSON.stringify({ error: "Conta sem e-mail associado. Adicione um e-mail no seu perfil para gerenciar o plano." }),
      { status: 400, headers: { ...cors(req), "Content-Type": "application/json" } },
    );
  }

  try {
    // Admins/super admins (per user_roles table) bypass Stripe sync entirely.
    if (auth.isAdmin) {
      return new Response(JSON.stringify({ plan: auth.plan, subscribed: auth.plan !== "free" }), {
        headers: { ...cors(req), "Content-Type": "application/json" },
      });
    }

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    // Missing binding is not evidence that a paid account has no subscription.
    const { data: profile, error: profileError } = await supabaseClient.from("profiles")
      .select("stripe_customer_id").eq("id", auth.userId).single();
    if (profileError || !profile) throw new Error("Billing binding unavailable");
    const customerId = customerIdFromProfile(profile);
    if (!customerId) {
      if (auth.plan !== "free") {
        return new Response(JSON.stringify({ error: "Conta de pagamento não vinculada. Contate o suporte." }), {
          status: 409, headers: { ...cors(req), "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ plan: "free", subscribed: false }), {
        headers: { ...cors(req), "Content-Type": "application/json" },
      });
    }
    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      status: "active",
      limit: 10,
    });

    const { subscription: chosenSub } = bestActiveSubscription(
      subscriptions.data,
      BILLING_CATALOG,
    );
    const subscriptionEnd: string | null = chosenSub?.current_period_end
      ? new Date(chosenSub.current_period_end * 1000).toISOString()
      : null;

    // Só pula a varredura quando o plano já é vitalício: ter assinatura
    // profissional ativa NÃO pode esconder um vitalício já pago.
    const detectedPlan = await resolveCustomerPlan(subscriptions.data, {
      catalog: BILLING_CATALOG,
      scanForLifetimePurchase: async () => {
        const sessions = await stripe.checkout.sessions.list({
          customer: customerId,
          limit: 100,
        });
        for (const session of sessions.data) {
          if (!isPaidOneTimeCheckout(session)) continue;
          const lineItems = await stripe.checkout.sessions.listLineItems(session.id);
          if (lineItemsContainLifetime(lineItems.data, LIFETIME_PRICE_ID)) return true;
        }
        return false;
      },
    });

    await persistOrThrow(
      async () =>
        await supabaseClient
          .from("profiles")
          .update({ plan: detectedPlan })
          .eq("id", auth.userId),
      "Could not persist verified subscription plan",
    );

    return new Response(JSON.stringify({
      plan: detectedPlan,
      subscribed: detectedPlan !== "free",
      subscription_end: subscriptionEnd,
    }), {
      headers: { ...cors(req), "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("check-subscription error:", error);
    return new Response(JSON.stringify({ error: "Unable to verify subscription" }), {
      headers: { ...cors(req), "Content-Type": "application/json" },
      status: 500,
    });
  }
});
