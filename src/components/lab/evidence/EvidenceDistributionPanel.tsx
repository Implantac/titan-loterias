import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  XAxis, YAxis, Tooltip, 
  ResponsiveContainer, ReferenceLine, AreaChart, Area 
} from "recharts";
import { RankingEntry } from "@/engine/strategy-evolution/types";
import { TrendingUp, Info, CheckCircle2, ShieldAlert, Plus } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface EvidenceDistributionPanelProps {
  rankings: RankingEntry[];
  onIterationsChange?: (val: number) => void;
  currentIterations?: number;
}

export function EvidenceDistributionPanel({ rankings, onIterationsChange, currentIterations }: EvidenceDistributionPanelProps) {
  const topStrategy = rankings[0];

  const [customIterations, setCustomIterations] = useState<string>(currentIterations?.toString() || "100000");
  const [showCustom, setShowCustom] = useState(false);

  const distributionData = useMemo(() => {
    if (!topStrategy?.metrics.monteCarloData) return [];
    
    const data = topStrategy.metrics.monteCarloData;
    const buckets: Record<string, number> = {};
    const min = Math.min(...data);
    const max = Math.max(...data);
    const step = (max - min) / 20;

    for (let i = 0; i < 20; i++) {
      const lo = min + i * step;
      const hi = min + (i + 1) * step;
      const key = lo.toFixed(3);
      buckets[key] = data.filter(v => v >= lo && v < hi).length;
    }

    return Object.entries(buckets).map(([lift, count]) => ({
      lift: parseFloat(lift),
      count
    }));
  }, [topStrategy]);

  if (!topStrategy) return null;

  const isSignificant = topStrategy.metrics.pValue < 0.05;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="bg-card/40 border-border/40 backdrop-blur-md lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                Distribuição Monte Carlo: {topStrategy.strategyName}
              </CardTitle>
              <Badge variant={isSignificant ? "default" : "outline"} className={isSignificant ? "bg-emerald-500/20 text-emerald-500 border-emerald-500/30 font-black italic" : "bg-destructive/10 text-destructive border-destructive/20 font-black italic"}>
                {isSignificant ? "Sinal Validado" : "Atenção: Ruído Estatístico"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[300px] w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={distributionData}>
                  <defs>
                    <linearGradient id="colorDist" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis 
                    dataKey="lift" 
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10, fontFamily: "JetBrains Mono" }}
                  />
                  <YAxis hide />
                  <Tooltip 
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="bg-background/95 backdrop-blur-md border border-border p-3 rounded-xl shadow-2xl text-xs">
                            <p className="text-muted-foreground mb-1">Intervalo de Lift</p>
                            <p className="font-mono font-bold text-primary">{payload[0].payload.lift.toFixed(3)}x</p>
                            <p className="text-[10px] text-muted-foreground mt-1">Frequência: {payload[0].value} iterações</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <ReferenceLine x={1.0} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" label={{ value: 'Random', position: 'top', fill: "hsl(var(--muted-foreground))", fontSize: 10 }} />
                  <ReferenceLine x={topStrategy.metrics.lift} stroke="hsl(var(--primary))" strokeWidth={2} label={{ value: 'Real', position: 'top', fill: "hsl(var(--primary))", fontSize: 10, fontWeight: 'bold' }} />
                  <Area 
                    type="monotone" 
                    dataKey="count" 
                    stroke="hsl(var(--primary))" 
                    fillOpacity={1} 
                    fill="url(#colorDist)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className={`mt-6 p-4 rounded-xl border flex items-start gap-3 ${
              isSignificant ? "bg-muted/20 border-border/50" : "bg-destructive/5 border-destructive/20"
            }`}>
              {isSignificant ? (
                <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
              )}
              <div className="space-y-2">
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {isSignificant 
                    ? `VALOR P: Este gráfico confirma que a performance real (${topStrategy.metrics.lift.toFixed(2)}x) está fora da zona de ruído aleatório. O sinal possui significância estatística validada.`
                    : "ALERTA CRÍTICO: O desempenho observado está DENTRO da zona de ruído aleatório. Não existe evidência estatística suficiente para validar este sinal (Hipótese Nula não rejeitada)."}
                </p>
                <p className="text-[10px] text-amber-500/80 italic">
                  DISCLAIMER: Performance histórica não é garantia de resultados futuros. A variância aleatória pode simular ganhos temporários sem vantagem matemática real.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/40 border-border/40 backdrop-blur-md">
          <CardHeader>
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-primary" />
              Confiança (H0 Baseline)
            </CardTitle>
            {onIterationsChange && (
              <div className="flex items-center gap-2">
                {!showCustom ? (
                  <Select 
                    value={currentIterations?.toString()} 
                    onValueChange={(val) => {
                      if (val === "custom") {
                        setShowCustom(true);
                      } else {
                        onIterationsChange(parseInt(val));
                      }
                    }}
                  >
                    <SelectTrigger className="h-7 w-[110px] text-[10px] font-bold bg-background/50 border-white/10 italic">
                      <SelectValue placeholder="Iterações" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10000" className="text-[10px] font-medium">10.000 (Rápido)</SelectItem>
                      <SelectItem value="100000" className="text-[10px] font-medium">100.000 (Elite)</SelectItem>
                      <SelectItem value="custom" className="text-[10px] font-medium italic">+ Customizar...</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex items-center gap-1">
                    <Input 
                      type="number" 
                      value={customIterations}
                      onChange={(e) => setCustomIterations(e.target.value)}
                      className="h-7 w-20 text-[10px] font-bold bg-background/50 border-white/10 px-2"
                      placeholder="Qtd..."
                    />
                    <Button 
                      size="icon" 
                      className="h-7 w-7" 
                      onClick={() => {
                        const val = parseInt(customIterations);
                        if (val > 0) {
                          onIterationsChange(val);
                          setShowCustom(false);
                        }
                      }}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-7 w-7 text-muted-foreground" 
                      onClick={() => setShowCustom(false)}
                    >
                      <Plus className="w-3 h-3 rotate-45" />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-6">
            {topStrategy.metrics.monteCarloStats && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-muted/20 border border-border/50">
                <div className="space-y-1">
                  <p className="text-[9px] uppercase font-black text-muted-foreground">Média H0</p>
                  <p className="font-mono text-xs">{topStrategy.metrics.monteCarloStats.mean.toFixed(4)}x</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] uppercase font-black text-muted-foreground">Mediana H0</p>
                  <p className="font-mono text-xs">{topStrategy.metrics.monteCarloStats.median.toFixed(4)}x</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] uppercase font-black text-muted-foreground">P5 (Ruído)</p>
                  <p className="font-mono text-xs">{topStrategy.metrics.monteCarloStats.p5.toFixed(4)}x</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] uppercase font-black text-muted-foreground">P95 (Sinal)</p>
                  <p className="font-mono text-xs">{topStrategy.metrics.monteCarloStats.p95.toFixed(4)}x</p>
                </div>
                <div className="col-span-2 pt-2 border-t border-border/30">
                  <p className="text-[8px] text-muted-foreground italic">
                    Baseado em {topStrategy.metrics.monteCarloStats.iterations.toLocaleString()} iterações aleatórias.
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex justify-between items-center text-[10px] uppercase font-black text-muted-foreground">
                <span>Grau de Evidência</span>
                <Badge variant="outline" className={`font-mono text-[10px] ${
                  topStrategy.metrics.evidenceGrade === 'E4' ? 'border-emerald-500 text-emerald-500' :
                  topStrategy.metrics.evidenceGrade === 'E3' ? 'border-blue-500 text-blue-500' :
                  topStrategy.metrics.evidenceGrade === 'E0' ? 'border-destructive text-destructive' : ''
                }`}>
                  {topStrategy.metrics.evidenceGrade || 'E0'}
                </Badge>
              </div>
              <p className="text-[10px] text-muted-foreground italic leading-tight">
                {topStrategy.metrics.evidenceExplanation}
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[10px] uppercase font-black text-muted-foreground">
                <span>Lift Observado</span>
                <span className="text-primary">{topStrategy.metrics.lift.toFixed(3)}x</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted/20 overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${Math.min(100, (topStrategy.metrics.lift / 1.5) * 100)}%` }} />
              </div>
            </div>

            <div className="pt-4 border-t border-border/50 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-black text-muted-foreground">Z-Score (Real)</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {topStrategy.metrics.zScore.toFixed(2)}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-black text-muted-foreground">P-Value (Simulado)</span>
                <span className={`font-mono text-[10px] font-bold ${topStrategy.metrics.pValue < 0.05 ? "text-emerald-500" : "text-amber-500"}`}>
                  {topStrategy.metrics.pValue < 0.001 ? "< 0.001" : topStrategy.metrics.pValue.toFixed(3)}
                </span>
              </div>
            </div>

            <div className={`p-4 rounded-xl border flex flex-col items-center justify-center gap-2 ${
              isSignificant ? "bg-emerald-500/10 border-emerald-500/20" : "bg-destructive/10 border-destructive/20"
            }`}>
              <div className="flex items-center gap-2">
                {isSignificant ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-destructive" />
                )}
                <span className={`text-xs font-black uppercase tracking-tighter italic ${isSignificant ? "text-emerald-500" : "text-destructive"}`}>
                  {isSignificant ? "Veredito: Sinal Validado" : "Veredito: Ruído Detectado"}
                </span>
              </div>
              <span className="text-[10px] text-center opacity-70 leading-tight">
                {isSignificant 
                  ? `ANÁLISE: A performance (${topStrategy.metrics.lift.toFixed(2)}x) supera a variância simulada em 100k iterações com alta confiança. Sinal validado contra o acaso.`
                  : "ANÁLISE: A performance está dentro da variância esperada para seleções aleatórias. ALTO RISCO DE OVERFITTING E RUÍDO."}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
