import { useState, useCallback } from "react";
import { useLotteryContext } from "@/contexts/LotteryContext";
import { useGenerationHistory } from "@/hooks/useGenerationHistory";
import { runIntelligentPipeline } from "@/ai/knowledge/strategiesLibrary";
import { evaluateBetQuality } from "@/engine/stats/bet-quality";

export function useBetGenerator() {
  const { config, stats, draws, selectedLottery } = useLotteryContext();
  const { saveGeneration } = useGenerationHistory(selectedLottery);
  const [luckyGame, setLuckyGame] = useState<any | null>(null);
  const [generating, setGenerating] = useState(false);

  const generateGame = useCallback((profile: "conservative" | "balanced" | "aggressive" | "ia_premium" = "balanced") => {
    if (stats.length === 0 || draws.length === 0) return;
    setGenerating(true);
    
    // Simulate processing time for a "neural" feel
    setTimeout(async () => {
      try {
        const strategyMap = {
          conservative: "Tendência Conservadora",
          balanced: "Equilíbrio Estrutural",
          aggressive: "Critérios Combinados",
          ia_premium: "Heurísticas Combinadas"
        };

        const result = runIntelligentPipeline(stats, draws, selectedLottery, profile === "ia_premium" ? "ml" : "balance", 1);
        if (result.games.length > 0) {
          const bet = result.games[0];
          const quality = evaluateBetQuality(bet, stats, config, draws);
          
          // Score é exatamente o da engine (sem bônus por perfil): o breakdown
          // exibido precisa fechar com o total.
          const score = quality.overall;
          
          const gameData = { 
            numbers: bet, 
            score, 
            strategy: strategyMap[profile],
            description: "Jogo planejado por heurística estatística sobre o histórico. Não prevê sorteio nem aumenta a probabilidade de prêmio.",
            reasons: quality.strengths,
            quality,
            pipeline: { filters: [], score }
          };

          setLuckyGame(gameData);
          await saveGeneration(gameData);
        }
      } catch (error) {
        console.error("Error generating game:", error);
      } finally {
        setGenerating(false);
      }
    }, 1200);
  }, [stats, draws, selectedLottery, saveGeneration, config]);

  return {
    luckyGame,
    generating,
    generateGame,
    setLuckyGame
  };
}
