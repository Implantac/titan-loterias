import { useState } from "react";
import { NumberStats } from "@/engine/stats/statistics";
import { LotteryConfig } from "@/data/lotteries";
import { BetCard } from "@/components/lottery/BetCard";
import { useLotteryContext } from "@/contexts/LotteryContext";
import { Button } from "@/components/ui/button";
import { Sparkles } from "lucide-react";
import { evaluateBetQuality } from "@/engine/stats/bet-quality";
import { generateSmartBet } from "@/engine/stats/statistics";

interface Props {
  stats: NumberStats[];
  config: LotteryConfig;
  onSaveBet?: (numbers: number[], strategy?: string, score?: number, grade?: string) => void;
}

export function BetGenerator({ stats, config, onSaveBet }: Props) {
  const { draws, hotNumbers, coldNumbers } = useLotteryContext();
  const [bets, setBets] = useState<any[]>([]);
  const [generating, setGenerating] = useState(false);

  const generate = (count: number) => {
    setGenerating(true);
    setTimeout(() => {
      const newBets: Array<{ numbers: number[]; quality: ReturnType<typeof evaluateBetQuality> }> = [];
      for (let i = 0; i < count; i++) {
        const numbers = generateSmartBet(stats, config.pick);
        const quality = evaluateBetQuality(numbers, stats, config, draws);
        newBets.push({ numbers, quality });
      }
      setBets(newBets);
      setGenerating(false);
    }, 100);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-wrap gap-3 p-4 rounded-2xl bg-primary/5 border border-primary/20 backdrop-blur-sm">
        {[1, 3, 5, 10].map(n => (
          <Button 
            key={n} 
            variant="outline" 
            size="sm" 
            onClick={() => generate(n)} 
            disabled={generating} 
            className="flex-1 min-w-[120px] h-10 px-4 rounded-xl border-primary/20 bg-background/50 hover:bg-primary/10 text-primary font-black uppercase tracking-widest text-[10px] transition-all hover:scale-105 active:scale-95 group"
          >
            <Sparkles className={`w-3.5 h-3.5 mr-2 ${generating ? "animate-pulse" : "group-hover:rotate-12 transition-transform"}`} />
            {n} {n > 1 ? "jogos" : "jogo"}
          </Button>
        ))}
      </div>

      <div className="grid gap-4">
        {bets.map((bet, i) => (
          <BetCard
            key={i}
            rank={i + 1}
            numbers={bet.numbers}
            score={bet.quality.overall}
            grade={bet.quality.grade}
            strategyLabel="Critério ponderado"
            quality={bet.quality}
            hotNumbers={hotNumbers}
            coldNumbers={coldNumbers}
            onSave={onSaveBet ? () => onSaveBet(bet.numbers, "Critério ponderado", bet.quality.overall, bet.quality.grade) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
