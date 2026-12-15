import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MegaViradaBanner } from "../../src/components/landing/MegaViradaBanner.tsx";

/**
 * PROPRIEDADE PROTEGIDA
 * A campanha de fim de ano (1) só aparece no período divulgado pela Caixa,
 * (2) usa vídeo leve, silencioso e com controle acessível e (3) aponta para a
 * notícia oficial — sem prometer prêmio nem vantagem.
 *
 * ANTES: o teste lia `MegaViradaBanner.tsx` como texto e procurava `muted`,
 * `playsInline` e o rótulo do botão. Passava mesmo que o atributo existisse sem
 * efeito, e quebrava com qualquer reformatação de JSX.
 * AGORA: renderiza o componente e inspeciona o DOM de verdade.
 */

function renderAt(iso: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
  return render(
    <MemoryRouter>
      <MegaViradaBanner />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("banner da Mega da Virada", () => {
  it("não aparece antes da data divulgada pela Caixa", () => {
    renderAt("2026-10-15T12:00:00-03:00");
    expect(screen.queryByText("Mega da Virada 2026")).toBeNull();
  });

  it("aparece no período da campanha", () => {
    renderAt("2026-12-15T12:00:00-03:00");
    expect(screen.getByText("Mega da Virada 2026")).toBeTruthy();
  });

  it("não aparece depois do fechamento das apostas", () => {
    renderAt("2027-01-02T12:00:00-03:00");
    expect(screen.queryByText("Mega da Virada 2026")).toBeNull();
  });

  it("usa vídeo silencioso e inline, com controle acessível", () => {
    const { container } = renderAt("2026-12-15T12:00:00-03:00");
    const video = container.querySelector("video")!;

    // Silencioso e inline são requisitos de navegador e de acessibilidade:
    // sem eles o vídeo é bloqueado ou abre em tela cheia no celular.
    // Autoplay só é permitido pelo navegador porque o vídeo é silencioso.
    expect(video.muted).toBe(true);
    expect(video.autoplay).toBe(true);
    expect(video.getAttribute("playsinline")).not.toBeNull();
    expect(video.getAttribute("poster")).toBe("/media/mega-virada-2026-poster.jpg");

    // O controle tem rótulo acessível, não é só um ícone.
    expect(
      screen.getByRole("button", { name: /vídeo da Mega da Virada/i }),
    ).toBeTruthy();
  });

  it("declara a estimativa como estimativa e aponta para a fonte oficial", () => {
    renderAt("2026-12-15T12:00:00-03:00");

    expect(screen.getByText(/sujeita a atualização/)).toBeTruthy();
    expect(screen.getByText(/nenhum método garante acertos/i)).toBeTruthy();
    expect(screen.getByText(/O Titan não registra apostas nem vende cotas/)).toBeTruthy();

    const source = screen.getByRole("link", { name: /Fonte: Caixa Notícias/i });
    expect(source.getAttribute("href")).toMatch(
      /^https:\/\/caixanoticias\.caixa\.gov\.br\//,
    );
  });
});
