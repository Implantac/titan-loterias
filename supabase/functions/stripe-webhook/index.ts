// Stripe webhook — receives subscription/checkout events and syncs profiles.plan
// Public endpoint (no JWT). Signature is verified with STRIPE_WEBHOOK_SECRET.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { PRODUCT_TO_PLAN, LIFETIME_PRICE_ID, PLAN_RANK } from "../_shared/billing.ts";
import { corsFor } from "../_shared/cors.ts";

/** Headers aceitos por esta função (preservados do literal original). */
const ALLOW_HEADERS =
  "authorization, x-client-info, apikey, content-type, stripe-signature";

/** CORS por requisição — ver `_shared/cors.ts`. */
const cors = (req?: Request | null) => corsFor(req ?? null, ALLOW_HEADERS);


const log = (step: string, details?: unknown) => {
  const suffix = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[STRIPE-WEBHOOK] ${step}${suffix}`);
};


const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const stripe = stripeKey ? new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" }) : null;
const admin = createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } });

async function computePlanForCustomer(customerId: string): Promise<"free" | "premium" | "professional" | "lifetime"> {
  if (!stripe) return "free";

  let detected: "free" | "premium" | "professional" | "lifetime" = "free";

  // Active subscriptions → highest ranked plan
  const subs = await stripe.subscriptions.list({ customer: customerId, status: "active", limit: 10 });
  for (const sub of subs.data) {
    const productId = sub.items.data[0]?.price.product as string | undefined;
    if (!productId) continue;
    const plan = PRODUCT_TO_PLAN[productId];
    if (plan && PLAN_RANK[plan] > PLAN_RANK[detected]) detected = plan;
  }

  // Lifetime one-time purchases
  if (detected !== "lifetime") {
    const sessions = await stripe.checkout.sessions.list({ customer: customerId, limit: 100 });
    for (const session of sessions.data) {
      if (session.payment_status !== "paid" || session.mode !== "payment") continue;
      const items = await stripe.checkout.sessions.listLineItems(session.id);
      if (items.data.some((li) => li.price?.id === LIFETIME_PRICE_ID)) {
        detected = "lifetime";
        break;
      }
    }
  }

  return detected;
}

/** A Stripe customer must already be bound to exactly one authenticated profile. */
type PlanSyncResult = "ok" | "missing" | "error";
async function syncPlanByCustomer(customerId: string, plan: string, eventId: string): Promise<PlanSyncResult> {
  const { error, count } = await admin.from("profiles")
    .update({ plan }, { count: "exact" }).eq("stripe_customer_id", customerId);
  if (error) {
    log("profile plan update failed", { eventId });
    return "error";
  }
  if (count !== 1) {
    // Never assign a paid plan based on a mutable email. Flag unmatched events
    // for a manual, audited reconciliation before acknowledging delivery.
    const { error: recErr } = await admin.from("webhook_events").upsert({
      event_id: `pending-plan:${eventId}`,
      event_type: "plan_sync.missing_binding",
      payload: { customerId, plan },
    }, { onConflict: "event_id", ignoreDuplicates: true });
    if (recErr) return "error";
    log("WARN no bound profile for customer", { eventId });
    return "missing";
  }
  return "ok";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });

  if (!stripe || !webhookSecret) {
    log("ERROR missing config", { hasStripeKey: !!stripe, hasWebhookSecret: !!webhookSecret });
    return new Response(
      JSON.stringify({ error: "Webhook not configured. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET." }),
      { status: 500, headers: { ...cors(req), "Content-Type": "application/json" } },
    );
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    log("ERROR missing signature");
    return new Response(JSON.stringify({ error: "Missing stripe-signature" }), {
      status: 400,
      headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  const rawBody = await req.text();
  let event: Stripe.Event;
  try {
    // constructEventAsync is required in Deno (Web Crypto, no Node crypto)
    event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
  } catch (err) {
    log("ERROR signature verification failed", { message: (err as Error).message });
    return new Response(JSON.stringify({ error: "Invalid signature" }), {
      status: 400,
      headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  log("event received", { id: event.id, type: event.type });

  // ── Idempotência ────────────────────────────────────────────────────────
  // O Stripe reenvia eventos. Sem este controle, o mesmo evento pode ser
  // processado várias vezes e não há trilha de auditoria de pagamento.
  try {
    const { data: already, error: lookupError } = await admin
      .from("webhook_events")
      .select("id")
      .eq("event_id", event.id)
      .maybeSingle();
    if (lookupError) throw new Error("Webhook event lookup unavailable");
    if (already) {
      log("event already processed — skipping", { id: event.id });
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { ...cors(req), "Content-Type": "application/json" },
      });
    }
  } catch {
    // Without a reliable event ledger, acknowledge nothing: Stripe can retry.
    return new Response(JSON.stringify({ error: "Webhook event ledger unavailable" }), {
      status: 500, headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }

  try {
    let syncFailed = false;

    switch (event.type) {
      case "checkout.session.completed":
      // Pix é assíncrono: o pagamento só se confirma neste evento posterior.
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        const customerId = (session.customer as string) || null;
        if (!customerId || session.payment_status !== "paid") break;
        let plan = await computePlanForCustomer(customerId);
        // The just-paid session may not yet appear in the customer session list.
        // Verify its own line items before acknowledging a lifetime purchase.
        if (session.mode === "payment") {
          const items = await stripe.checkout.sessions.listLineItems(session.id);
          if (items.data.some(item => item.price?.id === LIFETIME_PRICE_ID)) plan = "lifetime";
        }
        if ((await syncPlanByCustomer(customerId, plan, event.id)) === "error") syncFailed = true;
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const customerId = sub.customer as string;
        const plan = await computePlanForCustomer(customerId);
        if ((await syncPlanByCustomer(customerId, plan, event.id)) === "error") syncFailed = true;
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = invoice.customer as string;
        const plan = await computePlanForCustomer(customerId);
        if ((await syncPlanByCustomer(customerId, plan, event.id)) === "error") syncFailed = true;
        break;
      }

      default:
        log("event ignored", { type: event.type });
    }

    // CRÍTICO: se a atualização do plano falhou, NÃO podemos responder 200.
    // O Stripe consideraria o evento entregue e nunca reenviaria — o cliente
    // pagaria e ficaria preso no plano free. Respondendo 500 o Stripe reprocessa
    // com backoff automático.
    if (syncFailed) {
      log("ERROR plan sync failed — returning 500 so Stripe retries", { id: event.id });
      return new Response(JSON.stringify({ error: "Plan sync failed; retry scheduled" }), {
        status: 500,
        headers: { ...cors(req), "Content-Type": "application/json" },
      });
    }

    const { error: recordError } = await admin.from("webhook_events").insert({
      event_id: event.id,
      event_type: event.type,
      processed_at: new Date().toISOString(),
    });
    // Duplicate delivery may race the lookup; the first delivery already recorded it.
    if (recordError && recordError.code !== "23505")
      throw new Error("Could not record processed webhook event");

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { ...cors(req), "Content-Type": "application/json" },
    });
  } catch (err) {
    log("ERROR handler failed", { message: (err as Error).message });
    return new Response(JSON.stringify({ error: "Handler failed" }), {
      status: 500,
      headers: { ...cors(req), "Content-Type": "application/json" },
    });
  }
});
