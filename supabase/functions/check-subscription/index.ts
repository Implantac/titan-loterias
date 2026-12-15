import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { requireUserAuth, CORS_ALLOW_HEADERS } from "../_shared/auth.ts";
import { corsFor } from "../_shared/cors.ts";
import { PRODUCT_TO_PLAN, LIFETIME_PRICE_ID } from "../_shared/billing.ts";

/** CORS por requisição — ver `_shared/cors.ts`. */
const cors = (req?: Request | null) => corsFor(req ?? null, CORS_ALLOW_HEADERS);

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
    if (!profile.stripe_customer_id) {
      if (auth.plan !== "free") {
        return new Response(JSON.stringify({ error: "Conta de pagamento não vinculada. Contate o suporte." }), {
          status: 409, headers: { ...cors(req), "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ plan: "free", subscribed: false }), {
        headers: { ...cors(req), "Content-Type": "application/json" },
      });
    }
    const customerId = profile.stripe_customer_id;
    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      status: "active",
      limit: 10,
    });

    let detectedPlan = "free";
    let subscriptionEnd: string | null = null;

    if (subscriptions.data.length > 0) {
      for (const sub of subscriptions.data) {
        const productId = sub.items.data[0].price.product as string;
        const plan = PRODUCT_TO_PLAN[productId];
        if (plan === "professional" || (plan === "premium" && detectedPlan === "free")) {
          detectedPlan = plan;
          subscriptionEnd = new Date(sub.current_period_end * 1000).toISOString();
        }
      }
    }

    if (detectedPlan !== "lifetime") {
      const sessions = await stripe.checkout.sessions.list({
        customer: customerId,
        limit: 100,
      });
      for (const session of sessions.data) {
        if (session.payment_status === "paid" && session.mode === "payment") {
          const lineItems = await stripe.checkout.sessions.listLineItems(session.id);
          for (const item of lineItems.data) {
            if (item.price?.id === LIFETIME_PRICE_ID) {
              detectedPlan = "lifetime";
              break;
            }
          }
        }
        if (detectedPlan === "lifetime") break;
      }
    }

    const { error: updateError } = await supabaseClient.from("profiles")
      .update({ plan: detectedPlan }).eq("id", auth.userId);
    if (updateError) throw new Error("Could not persist verified subscription plan");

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
