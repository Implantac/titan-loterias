import { describe, it, expect } from "vitest";
import { userFacingSources, normalize } from "../support/copy-policy.ts";

/**
 * DIVULGAÇÕES OBRIGATÓRIAS
 *
 * O contrário das alegações proibidas: aqui estão as frases que PRECISAM existir,
 * porque são o que impede o cliente de confundir o Titan com uma casa lotérica.
 * Se alguém reescrever uma tela e apagar uma delas, este teste quebra.
 *
 * São verificações de texto de propósito: não há comportamento a exercitar — a
 * propriedade é a presença da frase para o leitor.
 */

const REQUIRED: Array<{ file: string; phrases: string[] }> = [
  {
    file: "src/pages/JogosSalvosPage.tsx",
    phrases: [
      // Jogo salvo não é aposta: a tela precisa dizer que a conferência é
      // retrospectiva e por comparação de dezenas.
      "comparação retrospectiva",
    ],
  },
  {
    file: "src/pages/ComoFuncionaPage.tsx",
    phrases: [
      "Registre os jogos somente nos canais oficiais da Caixa",
      "não confirmam transferência",
      "Não é simulação de prêmio",
    ],
  },
  {
    file: "src/pages/SuportePage.tsx",
    phrases: [
      "renova automaticamente a cada 12 meses",
      "Somente os canais oficiais da Caixa",
    ],
  },
  {
    file: "src/components/closing/ClosingProExportPanel.tsx",
    phrases: ["Meta não atingida", "Amostral: sem prova"],
  },
  {
    file: "src/components/closing/ClosingTicketPanel.tsx",
    phrases: [
      "não comprova aposta, pagamento, registro ou prêmio",
      "Não são volantes ou comprovantes oficiais de apostas",
    ],
  },
  {
    file: "src/utils/bolaoContract.ts",
    phrases: ["Não é bilhete, recibo de aposta", "não autentica o PDF inteiro"],
  },
  {
    file: "src/utils/pix.ts",
    phrases: ["não comprova aposta na Caixa"],
  },
  {
    file: "src/pages/BolaoPage.tsx",
    phrases: [
      "O Titan não consulta o banco e não confirma transferências",
      "As cotas se referem ao grupo inteiro de jogos",
      "Não aumenta a chance de acerto nem garante",
    ],
  },
  {
    file: "src/pages/CentralEstudosPage.tsx",
    phrases: ["Não há garantia de atualização em tempo real", "verificada exaustivamente"],
  },
  {
    file: "src/components/lottery/ExportCaixaDialog.tsx",
    phrases: ["Não cole códigos no console"],
  },
  {
    file: "src/components/lottery/PhysicalTicketCheckerDialog.tsx",
    phrases: ["Somente conferência de dezenas"],
  },
];

describe("divulgações obrigatórias na interface", () => {
  const sources = userFacingSources();

  it.each(REQUIRED)(
    "$file mantém as divulgações de segurança",
    ({ file, phrases }) => {
      const source = sources.find((s) => s.file === file);
      expect(source, `${file} deveria existir`).toBeDefined();
      const text = normalize(source!.text);
      const missing = phrases.filter((phrase) => !text.includes(normalize(phrase)));
      expect(missing).toEqual([]);
    },
  );
});
