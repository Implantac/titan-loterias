import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldAlert, ShieldCheck, Info, AlertTriangle } from "lucide-react";
import { EvidenceGrade } from '@/engine/contracts/quant';

interface VereditoApostadorProps {
  lift: number;
  zScore: number;
  pValue: number;
  grade: EvidenceGrade;
  lotteryName: string;
}

export function VereditoApostador({ lift, zScore, pValue, grade, lotteryName }: VereditoApostadorProps) {
  const isRobust = pValue < 0.05 && lift > 1.0;
  const isExperimental = !isRobust && pValue < 0.15 && lift > 1.0;
  
  let status: 'Sinal histórico forte' | 'Sinal histórico moderado' | 'Sinal exploratório' | 'Sem sinal distinguível' = 'Sem sinal distinguível';
  let colorClass = 'text-destructive border-destructive/50 bg-destructive/10';
  let Icon = ShieldAlert;
  let recommendation = "No recorte analisado, o resultado é indistinguível do acaso. Isso não é recomendação de apostar ou de não apostar: a decisão é de orçamento, e o valor esperado da loteria continua negativo.";

  if (grade === 'E4' || (lift > 1.05 && pValue < 0.01)) {
    status = 'Sinal histórico forte';
    colorClass = 'text-emerald-500 border-emerald-500/50 bg-emerald-500/10';
    Icon = ShieldCheck;
    recommendation = "No backtest, o lift ficou acima do esperado por chance neste recorte (grau E4). Desempenho passado não prevê sorteio futuro nem cria vantagem: não use isto como sinal para aumentar aposta.";
  } else if (grade === 'E3' || (lift > 1.02 && pValue < 0.05)) {
    status = 'Sinal histórico moderado';
    colorClass = 'text-blue-500 border-blue-500/50 bg-blue-500/10';
    Icon = ShieldCheck;
    recommendation = "No backtest, houve lift acima do acaso neste recorte (grau E3), com margem de erro. Não é evidência de vantagem futura; se jogar, defina antes um teto de gasto que caiba no orçamento.";
  } else if (isExperimental) {
    status = 'Sinal exploratório';
    colorClass = 'text-amber-500 border-amber-500/50 bg-amber-500/10';
    Icon = AlertTriangle;
    recommendation = "Sinal exploratório (E1/E2), sem significância estatística rigorosa (p > 0,05). Serve para estudo em simulador, não como indicação de aposta.";
  }

  return (
    <Card className="glass-card border-primary/20 overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-black uppercase italic tracking-tighter flex items-center gap-2">
            Leitura do backtest (passado)
          </CardTitle>
          <Badge className={`font-black tracking-widest px-3 py-1 rounded-lg ${colorClass}`}>
            {status}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-4 items-start">
          <div className={`p-3 rounded-2xl ${colorClass.split(' ')[2]} shrink-0`}>
            <Icon className={`w-8 h-8 ${colorClass.split(' ')[0]}`} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold leading-tight">
              {recommendation}
            </p>
            <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">
              Backtest histórico · {lotteryName} · não prevê o próximo sorteio
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 py-3 border-y border-border/40">
          <div className="text-center">
            <p className="text-[9px] text-muted-foreground uppercase font-black">1 − p-valor</p>
            <p className="text-xs font-mono font-bold">{((1 - pValue) * 100).toFixed(1)}%</p>
          </div>
          <div className="text-center">
            <p className="text-[9px] text-muted-foreground uppercase font-black">Lift no backtest</p>
            <p className="text-xs font-mono font-bold text-primary">{lift.toFixed(2)}x</p>
          </div>
          <div className="text-center">
            <p className="text-[9px] text-muted-foreground uppercase font-black">Z-Score</p>
            <p className="text-xs font-mono font-bold">{zScore.toFixed(2)}</p>
          </div>
        </div>

        <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
          <Info className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
          <p className="text-[10px] text-amber-500/80 italic leading-tight">
            Como ler: lift e p-valor descrevem o recorte passado testado. 1 − p-valor não é chance de ganhar, e lift acima de 1 no passado não é vantagem no próximo sorteio — todas as combinações válidas têm a mesma probabilidade.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
