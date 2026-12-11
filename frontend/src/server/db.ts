import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Base local de preços em SQLite (node:sqlite, sem dependência nativa).
 * Protótipo: em produção a mesma interface do repositório vai para Postgres.
 */

const SCHEMA = `
CREATE TABLE IF NOT EXISTS precos (
  id TEXT PRIMARY KEY,
  categoria TEXT,
  descricao TEXT NOT NULL,
  info_complementar TEXT,
  cpu TEXT, cpu_modelo TEXT, geracao INTEGER,
  ram_gb REAL, armazenamento_gb REAL, armazenamento_tipo TEXT, tela_pol REAL,
  orgao TEXT NOT NULL, unidade_orgao TEXT, uf TEXT, municipio TEXT,
  fornecedor TEXT, cnpj_fornecedor TEXT,
  unidade_medida TEXT, quantidade REAL, valor_estimado REAL,
  valor_unitario REAL NOT NULL,
  data_resultado TEXT, data_publicacao TEXT,
  link TEXT NOT NULL, api_resultado TEXT,
  status TEXT NOT NULL CHECK (status IN ('valido', 'descartado')),
  motivo_descarte TEXT,
  origem TEXT NOT NULL,
  coletado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_precos_busca ON precos (categoria, status, data_resultado);

-- Compras já varridas: a coleta incremental pula o que foi visto há pouco tempo.
CREATE TABLE IF NOT EXISTS compras_processadas (
  chave TEXT PRIMARY KEY,
  processado_em TEXT NOT NULL,
  itens_computador INTEGER NOT NULL
);

-- Log de coletas (sob demanda e periódica): base do TTL do cache-aside.
CREATE TABLE IF NOT EXISTS coletas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gatilho TEXT NOT NULL,
  categoria TEXT NOT NULL,
  iniciada_em TEXT NOT NULL,
  terminada_em TEXT,
  compras_varridas INTEGER DEFAULT 0,
  precos_novos INTEGER DEFAULT 0,
  interrompida INTEGER DEFAULT 0,
  erro TEXT
);
CREATE INDEX IF NOT EXISTS ix_coletas_cat ON coletas (categoria, iniciada_em);
`;

export function caminhoPadraoDb(): string {
  if (process.env.PRECOCERTO_DB) return path.resolve(process.env.PRECOCERTO_DB);
  // Em serverless só /tmp é gravável (e efêmero): serve para demo, não para produção.
  if (process.env.VERCEL) return "/tmp/precocerto.sqlite";
  return path.resolve(process.cwd(), "data", "precocerto.sqlite");
}

export function abrirDb(arquivo: string = caminhoPadraoDb()): DatabaseSync {
  if (arquivo !== ":memory:") fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  return db;
}

const globalDb = globalThis as unknown as { __precocertoDb?: DatabaseSync };

/** Conexão única por processo (sobrevive ao HMR do `next dev`). */
export function db(): DatabaseSync {
  globalDb.__precocertoDb ??= abrirDb();
  return globalDb.__precocertoDb;
}
