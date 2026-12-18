import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ScoreBreakdown, reconcileScore } from "./ScoreBreakdown";
import type { BetQualityReport } from "@/engine/stats/bet-quality";

const report: BetQualityReport = {
  overall: 82,
  grade: "A",
  dimensions: [
    { name: "Equilíbrio Par/Ímpar", score: 100, detail: "3 pares, 3 ímpares" },
    { name: "Cobertura de Faixa", score: 60, detail: "Espalhamento: 5 a 55" },
  ],
  dimensionBreakdown: {
    "Equilíbrio Par/Ímpar": 100,
    "Cobertura de Faixa": 60,
    "Componente Novo da Engine": 42,
  },
  warnings: ["Soma fora da faixa usual"],
  strengths: [],
  professional: { passRate: 0.8, averageScore: 0.8, isProfessional: true, reasons: [], warnings: [] },
};

describe("ScoreBreakdown", () => {
  it("reconcileScore expõe o resíduo quando os componentes não somam o total", () => {
    expect(reconcileScore(82, [{ name: "a", points: 50 }, { name: "b", points: 20 }])).toEqual({
      sum: 70,
      residual: 12,
    });
  });

  it("mostra todas as dimensões, componentes extras e o aviso de que não é probabilidade", () => {
    render(<ScoreBreakdown total={82} report={report} />);
    expect(screen.getByText(/Não é probabilidade de prêmio/)).toBeTruthy();
    expect(screen.getByText(/Equilíbrio Par\/Ímpar/)).toBeTruthy();
    expect(screen.getByText(/Cobertura de Faixa/)).toBeTruthy();
    // Componente que a engine retornou fora das dimensões não pode sumir.
    expect(screen.getByText(/Componente Novo da Engine/)).toBeTruthy();
    expect(screen.getByText(/Filtros estruturais aprovados: 80%/)).toBeTruthy();
    // Média simples (80) + diferença (+2) fecha no total exibido.
    expect(screen.getByText("80.0")).toBeTruthy();
    expect(screen.getByText("+2.0")).toBeTruthy();
    expect(screen.getByText(/Total \(média \+ diferença\)/)).toBeTruthy();
    expect(screen.queryByText(/Excelente|Alta Convergência/)).toBeNull();
  });

  it("em pontos, exibe o ajuste não detalhado em vez de esconder a diferença", () => {
    render(
      <ScoreBreakdown
        total={90}
        components={[
          { name: "Frequência", points: 40 },
          { name: "Atraso", points: 30 },
        ]}
      />,
    );
    expect(screen.getByText(/Ajuste não detalhado pela engine/)).toBeTruthy();
    expect(screen.getByText("+20.0")).toBeTruthy();
  });

  it("sem breakdown, avisa em vez de apresentar o número como qualidade", () => {
    render(<ScoreBreakdown total={75} />);
    expect(screen.getByText(/Breakdown não disponível/)).toBeTruthy();
    expect(screen.getByText(/Não é probabilidade de prêmio/)).toBeTruthy();
  });
});
