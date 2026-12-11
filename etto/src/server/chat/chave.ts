import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** Lê texto em UTF-8 ou UTF-16 (o `>` do PowerShell grava UTF-16LE). */
function lerTexto(arquivo: string): string {
  const buf = readFileSync(arquivo);
  const utf16 = (buf[0] === 0xff && buf[1] === 0xfe) || (buf.length > 1 && buf[1] === 0);
  return buf.toString(utf16 ? "utf16le" : "utf8").replace(/^\uFEFF/, "");
}

const NOMES = ["ANTHROPIC_API_KEY", "LLM_API_KEY"] as const;

function lerArquivo(arquivo: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(arquivo)) return out;
  const texto = lerTexto(arquivo).replace(/^﻿/, "");
  for (const linha of texto.split(/\r?\n/)) {
    const m = linha.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    if (v) out[m[1]] = v;
  }
  return out;
}

/**
 * Garante ANTHROPIC_API_KEY no process.env. Se o Next não carregou (variável vazia
 * exportada no shell, arquivo no lugar errado, servidor antigo), lê direto do disco:
 * etto/.env.local, etto/.env, raiz do repo e revisa-preco/.env.
 * Devolve o arquivo de onde veio, ou null se não achou.
 */
export function garantirChaveAnthropic(): string | null {
  if (process.env.ANTHROPIC_API_KEY) return "process.env";
  if (process.env.LLM_API_KEY) {
    process.env.ANTHROPIC_API_KEY = process.env.LLM_API_KEY;
    return "process.env";
  }
  if (process.env.ANTHROPIC_AUTH_TOKEN) return "process.env";
  const cwd = process.cwd();
  const candidatos = [
    path.join(cwd, ".env.local"),
    path.join(cwd, ".env"),
    path.join(cwd, "etto", ".env.local"),
    path.join(cwd, "..", ".env.local"),
    path.join(cwd, "..", ".env"),
    path.join(cwd, "..", "revisa-preco", ".env"),
  ];
  for (const arquivo of candidatos) {
    const vars = lerArquivo(arquivo);
    // último recurso: qualquer sk-ant-... no arquivo (aspas curvas, lixo de copiar/colar)
    const solta = existsSync(arquivo)
      ? lerTexto(arquivo).match(/sk-ant-[A-Za-z0-9_-]{20,}/)?.[0]
      : undefined;
    const chave = NOMES.map((n) => vars[n]).find(Boolean) ?? solta;
    if (chave) {
      process.env.ANTHROPIC_API_KEY = chave;
      if (vars.ANTHROPIC_MODEL && !process.env.ANTHROPIC_MODEL)
        process.env.ANTHROPIC_MODEL = vars.ANTHROPIC_MODEL;
      return arquivo;
    }
  }
  return null;
}
