import { Link } from "react-router-dom";
import { Crown, CheckCircle2, Loader2, ShieldCheck, Clock, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { motion } from "framer-motion";
import { useState } from "react";
import { createCheckoutSession } from "@/modules/subscriptions/application/subscriptionService";
import { toast } from "sonner";
import { useNavigate, useSearchParams } from "react-router-dom";
import { checkoutOutcome } from "@/lib/checkoutFeedback";
import { PlanFAQ } from "@/components/plans/PlanFAQ";
import { PlanTrustBar } from "@/components/plans/PlanTrustBar";
import { usePlanAccess } from "@/hooks/usePlanAccess";
import { Badge } from "@/components/ui/badge";

export default function PlanosPage() {
  const { session } = useAuth();
  const { currentPlan, isAdmin, isSuperAdmin } = usePlanAccess();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const interest = searchParams.get("interest");

  const handleCheckout = async (planId: "lifetime" | "annual") => {
    if (!session) {
      navigate(`/login?next=${encodeURIComponent(`/planos?interest=${planId}`)}`);
      return;
    }

    setLoadingPlan(planId);
    try {
      const result = await createCheckoutSession(planId, session.access_token);
      const outcome = checkoutOutcome(result);
      if (outcome.kind === "redirect") {
        window.location.assign(outcome.url);
        return;
      }
      if (outcome.kind === "already-active") toast.info(outcome.message);
      else toast.error(outcome.message);
    } catch (e: unknown) {
      // O texto cru do provedor ("Edge Function returned a non-2xx status code")
      // não orienta ninguém; fica no console e o usuário vê o que fazer.
      console.error("Checkout error:", e);
      toast.error("Não foi possível iniciar o pagamento", {
        description: "Nenhuma compra foi iniciada. Tente novamente em instantes ou fale com o suporte.",
      });
    } finally {
      setLoadingPlan(null);
    }
  };

  const isLifetime = currentPlan === "lifetime" || isAdmin || isSuperAdmin;

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-6 pt-6 pb-20">
      {(interest === "annual" || interest === "lifetime") && (
        <div className="rounded-lg border border-primary/30 p-3 text-sm text-muted-foreground space-y-2" role="status">
          <p>
            Você veio para avaliar o {interest === "annual" ? "plano anual com renovação automática" : "acesso vitalício de pagamento único"}. Confira as condições abaixo antes de escolher; nenhuma compra foi iniciada.
          </p>
          <Button
            size="sm"
            className="gap-2"
            onClick={() => handleCheckout(interest)}
            disabled={loadingPlan !== null}
          >
            {loadingPlan === interest ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            Continuar com este plano
          </Button>
        </div>
      )}
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="text-center pt-6 pb-10 max-w-3xl mx-auto space-y-4"
      >
        <Badge variant="outline" className="px-4 py-1.5 text-xs font-semibold tracking-wide bg-primary/10 text-primary border-primary/20 rounded-full inline-flex items-center gap-1.5">
          <Crown className="w-3.5 h-3.5" />
          Planos Oficiais Titan Loterias
        </Badge>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
          Escolha como deseja acessar a <span className="gradient-brand-text">Plataforma</span>
        </h1>
        <p className="text-muted-foreground text-base sm:text-lg font-normal leading-relaxed">
          Garanta o Acesso Vitalício com pagamento único ou assine pela temporada de 12 meses. Confira valor final e meios de pagamento no checkout. Direito de arrependimento de 7 dias conforme os Termos.
        </p>
      </motion.div>

      <p className="text-center text-sm text-muted-foreground mb-8">Antes de escolher: <Link to="/" className="text-primary underline">veja o exemplo e a tabela de recursos por modalidade</Link>. O Titan não registra apostas nem emite comprovantes da Caixa.</p>

      {/* Plans Comparison Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch mb-16">
        
        {/* Card 1: Plano Anual */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="lg:col-span-5 rounded-2xl border border-white/10 bg-card/40 backdrop-blur-xl p-6 sm:p-8 flex flex-col justify-between hover:border-white/20 transition-all"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-muted-foreground">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">Plano Anual</h3>
                  <p className="text-xs text-muted-foreground">Temporada de 12 meses</p>
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] font-mono border-white/10 text-muted-foreground">
                12 Meses
              </Badge>
            </div>

            <div className="p-4 rounded-xl bg-background/50 border border-white/5 mb-6">
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-black tracking-tight whitespace-nowrap text-foreground">R$ 69,90</span>
                <span className="text-xs text-muted-foreground">/ ano</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Equivalente a R$ 5,82 por mês com renovação anual.
              </p>
            </div>

            <ul className="space-y-3 mb-8">
              {[
                "Acesso por 12 meses a as modalidades disponíveis na plataforma",
                "Gerador com modelos estatísticos e heurísticos",
                "Módulo de Bolão com divisão de cotas e rateio",
                "Fechamentos matemáticos e conferência de jogos",
                "Exportação de fichas internas em PDF e planilhas",
                "Renovação anual recorrente",
              ].map((feat, i) => (
                <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-muted-foreground">
                  <CheckCircle2 className="w-4 h-4 text-muted-foreground/60 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <Button
              variant="outline"
              disabled={loadingPlan !== null}
              onClick={() => handleCheckout("annual")}
              className="w-full h-11 rounded-xl text-sm font-semibold border-white/15 hover:bg-white/5 text-foreground"
            >
              {loadingPlan === "annual" ? <Loader2 className="w-4 h-4 animate-spin" /> : "Escolher Plano Anual"}
            </Button>
            <p className="text-[10px] text-center text-muted-foreground/60 mt-2">
              Assinatura com renovação automática anual. Confira a próxima cobrança e o cancelamento no checkout.
            </p>
          </div>
        </motion.div>

        {/* Card 2: Acesso Vitalício (⭐ RECOMENDADO) */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="lg:col-span-7 rounded-2xl border-2 border-primary/50 bg-card/80 backdrop-blur-2xl p-6 sm:p-9 flex flex-col justify-between shadow-2xl shadow-primary/15 relative overflow-hidden group"
        >
          {/* Top highlight ribbon */}
          <div className="absolute top-0 right-0 bg-gradient-to-l from-primary via-primary/90 to-primary/80 text-primary-foreground font-extrabold text-[10px] tracking-wider uppercase px-4 py-1 rounded-bl-xl shadow-md">
            ⭐ PLANO VITALÍCIO
          </div>

          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-xl bg-primary/20 border border-primary/40 flex items-center justify-center text-primary shrink-0 shadow-sm">
                <Crown className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">
                  Acesso Vitalício Fundador
                </h3>
                <p className="text-xs text-primary font-medium">
                  Pagamento único · sem renovação automática
                </p>
              </div>
            </div>

            {/* Price Callout with Anchoring */}
            <div className="p-4 sm:p-5 rounded-xl bg-primary/5 border border-primary/25 mb-6 relative">
              <div className="flex items-baseline gap-2">
                  <span className="text-4xl sm:text-5xl font-black tracking-tight whitespace-nowrap text-foreground">R$ 99,90</span>
                  <span className="text-xs text-muted-foreground font-medium">pagamento único; confirme valor e métodos no checkout</span>
                </div>
                <p className="mt-3 border-t border-primary/15 pt-2 text-xs text-muted-foreground">Sem renovação automática neste plano. O anual é uma assinatura com renovação automática.</p>
              </div>

            <ul className="space-y-3 mb-8">
              {[
                "Pagamento único, sem renovação automática",
                "Acesso às modalidades disponíveis enquanto o serviço operar",
                "Recursos para organizar concursos especiais enquanto o serviço operar",
                "Módulo de Bolão Pro (divisão de cotas, resumos internos e WhatsApp)",
                "Fechamentos com verificação de cobertura e condições explícitas",
                "Filtros de redução de divisão de prêmio (split-avoidance)",
                "Atualizações incluídas conforme os Termos de Uso",
                "Canais de suporte informados na plataforma",
              ].map((feat, i) => (
                <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-foreground/90 font-normal leading-snug">
                  <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            {isLifetime ? (
              <div className="w-full py-4 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center gap-2 text-primary font-bold text-sm">
                <ShieldCheck className="w-5 h-5" />
                Seu Acesso Vitalício está Ativo
              </div>
            ) : (
              <Button
                disabled={loadingPlan !== null}
                onClick={() => handleCheckout("lifetime")}
                className="w-full h-12 sm:h-13 rounded-xl text-sm sm:text-base font-bold gradient-brand text-primary-foreground shadow-lg shadow-primary/25 hover:scale-[1.01] active:scale-[0.99] transition-all"
              >
                {loadingPlan === "lifetime" ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    Garantir Acesso Vitalício (R$ 99,90)
                    <ArrowRight className="ml-2 w-4 h-4" />
                  </>
                )}
              </Button>
            )}
            
            <div className="mt-3 flex items-center justify-center gap-2 text-[11px] sm:text-xs text-muted-foreground">
              <ShieldCheck className="w-3.5 h-3.5 text-primary" />
              <span>Pagamento único neste plano · Consulte checkout e Termos · Arrependimento em até 7 dias</span>
            </div>
          </div>
        </motion.div>
      </div>

      <PlanTrustBar />
      <PlanFAQ />
    </div>
  );
}
