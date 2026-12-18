import { useState, useMemo } from "react";
import { NumberStats, computeFrequencyStats } from "@/engine/stats/statistics";
import { LotteryConfig, DrawResult } from "@/data/lotteries";
import { GameOrchestrator, OrchestratedGame } from "@/engine/core/GameOrchestrator";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Brain, Sparkles, Zap, ChevronDown, ChevronUp, History } from "lucide-react";
import { toast } from "sonner";
import { BetCard } from "@/components/lottery/BetCard";
import { LotteryExtraCard } from "@/components/lottery/LotteryExtraCard";
import { requiresExtra } from "@/engine/lottery-extras";
import { AIAnalystBriefing } from "@/components/lottery/AIAnalystBriefing";
import { useLotteryContext } from "@/contexts/LotteryContext";
import { m, AnimatePresence } from "framer-motion";

type HistoryWindow = "all" | "10" | "20" | "50";

const WINDOW_OPTIONS: { value: HistoryWindow; label: string; hint: string }[] = [
  { value: "10", label: "Últimos 10", hint: "Tendência imediata" },
  { value: "20", label: "Últimos 20", hint: "Curto prazo" },
  { value: "50", label: "Últimos 50", hint: "Médio prazo" },
  { value: "all", label: "Histórico Total", hint: "Probabilidade real" },
];

interface Props {
  stats: NumberStats[];
  config: LotteryConfig;
  draws: DrawResult[];
  onSaveBet?: (numbers: number[], strategy?: string, score?: number, grade?: string) => void;
}

export function IntelligentGeneratorPanel({ stats, config, draws, onSaveBet }: Props) {
  const { hotNumbers, coldNumbers } = useLotteryContext();
  const [bets, setBets] = useState<OrchestratedGame[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [totalBets, setTotalBets] = useState(300);
  const [topResults, setTopResults] = useState(20);
  const [simulateHistory, setSimulateHistory] = useState(true);
  const [expandedBet, setExpandedBet] = useState<number | null>(null);
  const [historyWindow, setHistoryWindow] = useState<HistoryWindow>("all");

  // Slice draws based on user-selected analysis window
  const scopedDraws = useMemo(() => {
    if (historyWindow === "all") return draws;
    const n = parseInt(historyWindow, 10);
    return draws.slice(0, n);
  }, [draws, historyWindow]);

  // Recompute stats over the chosen window so probability/frequency reflects user intent
  const scopedStats = useMemo(() => {
    if (historyWindow === "all") return stats;
    return computeFrequencyStats(scopedDraws, config.numbers);
  }, [scopedDraws, stats, config.numbers, historyWindow]);

  const handleGenerate = () => {
    if (scopedDraws.length === 0) {
      toast.error("Sem sorteios suficientes para a janela selecionada.");
      return;
    }
    setIsGenerating(true);
    setTimeout(() => {
      const results = GameOrchestrator.generate({
        lotteryId: config.id,
        count: topResults,
        riskProfile: "balanced",
        filters: {
          avoidSequences: true,
          balanceParity: true,
          balanceHighLow: true,
          prioritizeHot: true,
          prioritizeCold: false,
          frameCenter: true,
          limitRepetition: true
        },
        stats: scopedStats,
        draws: scopedDraws,
        minScore: 30
      });
      setBets(results);
      setIsGenerating(false);
      const label = WINDOW_OPTIONS.find(o => o.value === historyWindow)?.label;
      toast.success(`${results.length} apostas geradas (base: ${label}, ${scopedDraws.length} sorteios)`);
    }, 100);
  };

  return (
    <Card className="border-primary/30 bg-card/80 backdrop-blur">
      <CardHeader className="p-4 sm:p-6">
        <CardTitle className="flex items-center gap-2 text-primary">
          <Brain className="h-6 w-6" />
          Gerador Titan (FAROL)
          <Badge variant="outline" className="ml-2 font-mono">v7.0 PRO</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 sm:space-y-6 p-4 sm:p-6">
        {/* History window selector — controls the analysis base */}
        <div className="p-4 rounded-lg bg-muted/30 border border-border/50 space-y-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Base de Análise · {scopedDraws.length} sorteios disponíveis
            </Label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {WINDOW_OPTIONS.map(opt => {
              const active = historyWindow === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setHistoryWindow(opt.value)}
                  className={`text-left p-2.5 rounded-md border transition-colors ${
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border/60 bg-background/40 text-foreground hover:border-primary/50"
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{opt.hint}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-muted/30 border border-border/50">
          <div className="space-y-2">
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Candidatos: {totalBets}</Label>
            <Slider value={[totalBets]} onValueChange={v => setTotalBets(v[0])} min={50} max={1000} step={50} />
          </div>
          <div className="space-y-2">
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Top resultados: {topResults}</Label>
            <Slider value={[topResults]} onValueChange={v => setTopResults(v[0])} min={5} max={50} step={5} />
          </div>
          <div className="flex items-center gap-2 pt-4">
            <Switch checked={simulateHistory} onCheckedChange={setSimulateHistory} />
            <Label className="text-xs">Simular histórico</Label>
          </div>
        </div>

        <Button onClick={handleGenerate} disabled={isGenerating || draws.length === 0} className="w-full gradient-brand h-12 uppercase font-black tracking-widest text-xs" size="lg">
          {isGenerating ? <><Zap className="h-4 w-4 animate-spin mr-2" /> Gerando jogos...</> : <><Sparkles className="h-4 w-4 mr-2" /> Gerar jogos por aderência estrutural</>}
        </Button>

        {bets.length > 0 && requiresExtra(config.id) && (
          <LotteryExtraCard lotteryId={config.id} />
        )}

        {bets.length > 0 && (
          <div className="grid gap-4">
            {bets.map((bet, idx) => (
              <div key={idx} className="space-y-2">
                <div onClick={() => setExpandedBet(expandedBet === idx ? null : idx)} className="cursor-pointer relative">
                  <BetCard
                    rank={idx + 1}
                    numbers={bet.numbers}
                    score={bet.titanScore}
                    grade={bet.quality.grade}
                    strategyLabel="Busca por aderência"
                    quality={bet.quality}
                    insights={bet.explanation.slice(0, 2)}
                    hotNumbers={hotNumbers}
                    coldNumbers={coldNumbers}
                    onSave={onSaveBet ? () => onSaveBet(bet.numbers, "Busca por aderência", bet.titanScore, bet.quality.grade) : undefined}
                  />
                  <div className="absolute top-4 right-4 text-muted-foreground opacity-40">
                    {expandedBet === idx ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </div>
                
                <AnimatePresence>
                  {expandedBet === idx && (
                    <m.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <AIAnalystBriefing 
                        score={bet.titanScore} 
                        reasons={bet.explanation} 

                      />
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            ))}

          </div>
        )}
      </CardContent>
    </Card>
  );
}
