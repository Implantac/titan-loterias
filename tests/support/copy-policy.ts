import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * Verificação de TEXTO DE PRODUTO (não de comportamento).
 *
 * Por que texto: a propriedade aqui é "esta promessa não pode ser feita em
 * nenhum lugar da interface". Não existe função a executar — a garantia é a
 * ausência de uma frase. Uma varredura do código é a verificação possível, e é
 * mais barata e mais ampla que renderizar dezenas de telas.
 *
 * Comparado ao teste anterior (que listava 20 arquivos à mão e comparava
 * substring crua), esta versão:
 * 1. varre TODO o `src/` + `index.html` — uma promessa proibida adicionada em
 *    qualquer arquivo novo é pega;
 * 2. remove comentários, para que uma explicação técnica citando a promessa não
 *    vire falso positivo;
 * 3. normaliza espaços, então uma frase quebrada em várias linhas de JSX
 *    continua sendo encontrada (antes passava despercebida).
 */

const COMMENT_BLOCK = /\/\*[\s\S]*?\*\//g;
const COMMENT_LINE = /^[ \t]*\/\/.*$/gm;

function stripComments(source: string): string {
  return source.replace(COMMENT_BLOCK, " ").replace(COMMENT_LINE, " ");
}

/** Colapsa espaços para comparar frases quebradas entre linhas. */
export function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === "__snapshots__") continue;
      walk(full, out);
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry) && !/\.(test|spec)\.[jt]sx?$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

export interface SourceSnippet {
  file: string;
  text: string;
}

/** Todos os textos de interface do projeto, sem comentários. */
export function userFacingSources(root = process.cwd()): SourceSnippet[] {
  const files = walk(resolve(root, "src"));
  const html = resolve(root, "index.html");
  return [...files, html].map((file) => ({
    file: file.replace(`${root}/`, ""),
    text: normalize(stripComments(readFileSync(file, "utf8"))),
  }));
}

/** Arquivos que contêm a frase (já normalizada). Lista vazia = nenhum. */
export function filesClaiming(
  sources: readonly SourceSnippet[],
  claim: string,
): string[] {
  const needle = normalize(claim);
  return sources.filter((s) => s.text.includes(needle)).map((s) => s.file);
}

/** Arquivos que contêm TODAS as frases exigidas (para divulgação obrigatória). */
export function fileContainingAll(
  sources: readonly SourceSnippet[],
  required: readonly string[],
): string | null {
  const found = sources.find((s) => required.every((r) => s.text.includes(normalize(r))));
  return found ? found.file : null;
}
