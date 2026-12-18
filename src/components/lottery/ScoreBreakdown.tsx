import type { BetQualityReport } from "@/engine/stats/bet-quality";

/**
 * ScoreBreakdown — exibição obrigatória junto de qualquer score (AGENTS.md:
 * "Every score shown to users exposes a breakdown of its components").
 *
 * Regras de honestidade:
 * - O score mede aderência a critérios estruturais/históricos. Não é
 *   probabilidade de prêmio: todas as combinações válidas têm a mesma chance.
 * - Todos os componentes que a engine retornar são exibidos, inclusive
 *   componentes extras fora das dimensões conhecidas.
 * - A conta fecha na tela: componentes + resíduo explicitado = total. Se a
 *   engine mudar e o breakdown deixar de somar, o resíduo aparece como
 *   "ajuste não detalhado pela engine" em vez de sumir.
 */

export interface ScoreComponentInput {
  name: string;
  /** Contribuição em pontos para o total (pode ser negativa). */
  points: number;
  detail?: string;
}

export function reconcileScore(total: number, components: ScoreComponentInput[]) {
  const sum = components.reduce((acc, c) => acc + c.points, 0);
  return { sum, residual: total - sum };
}

const fmt = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}`;

interface Props {
  total: number;
  /** Relatório completo da engine de qualidade (dimensões 0–100). */
  report?: BetQualityReport | null;
  /** Componentes em pontos que somam (ou deveriam somar) o total. */
  components?: ScoreComponentInput[];
  /** Componentes adicionais retornados pela engine, fora do formato conhecido. */
  extraComponents?: Record<string, number>;
  className?: string;
}

export function ScoreBreakdown({ total, report, components, extraComponents, className }: Props) {
  const extra = Object.entries(extraComponents ?? {}).map(([name, points]) => ({ name, points }));
  const pointComponents = [...(components ?? []), ...extra];

  return (
    <div className={`rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2 text-left ${className ?? ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Titan Score — componentes
        </p>
        <p className="font-mono tabular-nums text-sm font-bold">
          {total}
          <span className="text-muted-foreground font-normal">/100</span>
        </p>
      </div>
      <p className="text-[11px] text-muted-foreground leading-relaxed">
        Aderência a critérios estruturais e do histórico. <strong>Não é probabilidade de prêmio</strong>:
        todas as combinações válidas têm a mesma chance de serem sorteadas.
      </p>

      {report ? (
        <ReportBreakdown total={total} report={report} extra={extra} />
      ) : pointComponents.length > 0 ? (
        <PointsBreakdown total={total} components={pointComponents} />
      ) : (
        <p className="text-[11px] text-amber-500">
          Breakdown não disponível para este score (jogo antigo ou salvo sem componentes).
          Sem os componentes, não leia o número como qualidade do jogo.
        </p>
      )}
    </div>
  );
}

function PointsBreakdown({ total, components }: { total: number; components: ScoreComponentInput[] }) {
  const { residual } = reconcileScore(total, components);
  return (
    <div className="space-y-1">
      {components.map((c) => (
        <div key={c.name} className="flex justify-between gap-3 text-[11px] text-muted-foreground">
          <span>
            {c.name}
            {c.detail ? <span className="opacity-70"> · {c.detail}</span> : null}
          </span>
          <span className="font-mono tabular-nums text-foreground">{fmt(c.points)}</span>
        </div>
      ))}
      {Math.abs(residual) >= 0.05 && (
        <div className="flex justify-between gap-3 text-[11px] text-amber-500">
          <span>Ajuste não detalhado pela engine (arredondamento/limite/bônus)</span>
          <span className="font-mono tabular-nums">{fmt(residual)}</span>
        </div>
      )}
      <div className="flex justify-between gap-3 text-[11px] font-semibold border-t border-border/40 pt-1">
        <span>Total</span>
        <span className="font-mono tabular-nums">{total}/100</span>
      </div>
    </div>
  );
}

function ReportBreakdown({
  total,
  report,
  extra,
}: {
  total: number;
  report: BetQualityReport;
  extra: ScoreComponentInput[];
}) {
  const dimensions = report.dimensions ?? [];
  // Qualquer componente do dimensionBreakdown que não esteja nas dimensões
  // também é exibido: nada que a engine retornou pode ficar escondido.
  const known = new Set(dimensions.map((d) => d.name));
  const unlisted = Object.entries(report.dimensionBreakdown ?? {})
    .filter(([name]) => !known.has(name))
    .map(([name, score]) => ({ name, score }));

  // Se a engine retornar componentes em pontos, eles são a conta oficial:
  // exibidos ao lado de cada dimensão e somados até o total.
  const pointsByName = new Map((report.scoreBreakdown ?? []).map((c) => [c.name, c.points]));
  const pointExtras = (report.scoreBreakdown ?? []).filter((c) => !known.has(c.name));
  const hasPoints = (report.scoreBreakdown?.length ?? 0) > 0;

  const mean = dimensions.length
    ? dimensions.reduce((acc, d) => acc + d.score, 0) / dimensions.length
    : 0;
  // O total é média ponderada por modalidade + bônus/penalidade dos filtros
  // estruturais + arredondamento/limite. A diferença para a média simples é
  // exibida para a conta fechar na tela: média + diferença = total.
  const diff = total - mean;

  return (
    <div className="space-y-1.5">
      {dimensions.map((d) => (
        <div key={d.name} className="space-y-0.5">
          <div className="flex justify-between gap-3 text-[11px] text-muted-foreground">
            <span>
              {d.name}
              {d.detail ? <span className="opacity-70"> · {d.detail}</span> : null}
            </span>
            <span className="font-mono tabular-nums text-foreground">
              {Math.round(d.score)}/100
              {pointsByName.has(d.name) ? ` · ${fmt(pointsByName.get(d.name)!)} pts` : ""}
            </span>
          </div>
          <div className="h-1 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary/70"
              style={{ width: `${Math.max(0, Math.min(100, d.score))}%` }}
            />
          </div>
        </div>
      ))}
      {unlisted.map((c) => (
        <div key={c.name} className="flex justify-between gap-3 text-[11px] text-muted-foreground">
          <span>{c.name}</span>
          <span className="font-mono tabular-nums text-foreground">{Math.round(c.score)}/100</span>
        </div>
      ))}
      {extra.map((c) => (
        <div key={c.name} className="flex justify-between gap-3 text-[11px] text-muted-foreground">
          <span>{c.name}</span>
          <span className="font-mono tabular-nums text-foreground">{fmt(c.points)} pts</span>
        </div>
      ))}
      {pointExtras.map((c) => (
        <div key={c.name} className="flex justify-between gap-3 text-[11px] text-muted-foreground">
          <span>{c.name}</span>
          <span className="font-mono tabular-nums text-foreground">{fmt(c.points)} pts</span>
        </div>
      ))}
      {report.professional && (
        <p className="text-[11px] text-muted-foreground">
          Filtros estruturais aprovados: {Math.round(report.professional.passRate * 100)}% das verificações.
        </p>
      )}
      {hasPoints ? (
        <div className="border-t border-border/40 pt-1 space-y-1">
          {Math.abs(reconcileScore(total, report.scoreBreakdown ?? []).residual) >= 0.05 && (
            <div className="flex justify-between gap-3 text-[11px] text-amber-500">
              <span>Ajuste não detalhado pela engine (arredondamento/limite)</span>
              <span className="font-mono tabular-nums">
                {fmt(reconcileScore(total, report.scoreBreakdown ?? []).residual)}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-3 text-[11px] font-semibold">
            <span>Total (soma dos pontos acima)</span>
            <span className="font-mono tabular-nums">{total}/100</span>
          </div>
        </div>
      ) : (
        <div className="border-t border-border/40 pt-1 space-y-1">
          <div className="flex justify-between gap-3 text-[11px] text-muted-foreground">
            <span>Média simples das dimensões acima</span>
            <span className="font-mono tabular-nums text-foreground">{mean.toFixed(1)}</span>
          </div>
          <div className="flex justify-between gap-3 text-[11px] text-muted-foreground">
            <span>Ponderação por modalidade + bônus/penalidade dos filtros + arredondamento</span>
            <span className="font-mono tabular-nums text-foreground">{fmt(diff)}</span>
          </div>
          <div className="flex justify-between gap-3 text-[11px] font-semibold">
            <span>Total (média + diferença)</span>
            <span className="font-mono tabular-nums">{total}/100</span>
          </div>
        </div>
      )}
      {(report.warnings?.length ?? 0) > 0 && (
        <ul className="text-[11px] text-amber-500 list-disc pl-4">
          {report.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ScoreBreakdown;
