// Sobe o painel (next dev) e o agente Python Revisa Preço (uvicorn) com um comando só.
//   npm run dev
// A chave fica só em etto/.env.local (ANTHROPIC_API_KEY); o agente recebe a mesma.
// Na primeira vez cria revisa-preco/.venv e instala as dependências.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

/** Lê texto em UTF-8 ou UTF-16 (o `>` do PowerShell grava UTF-16LE). */
function lerTexto(arquivo) {
  const buf = readFileSync(arquivo);
  const utf16 = (buf[0] === 0xff && buf[1] === 0xfe) || (buf.length > 1 && buf[1] === 0);
  return buf.toString(utf16 ? "utf16le" : "utf8").replace(/^\uFEFF/, "");
}

const etto = path.resolve(import.meta.dirname, "..");
const agente = path.resolve(etto, "..", "revisa-preco");
const win = process.platform === "win32";
const venv = path.join(agente, ".venv");
const py = path.join(venv, win ? "Scripts" : "bin", win ? "python.exe" : "python");
const marcador = path.join(venv, ".instalado");

function lerEnv(arquivo) {
  if (!existsSync(arquivo)) return {};
  const out = {};
  for (const linha of lerTexto(arquivo)
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)) {
    const m = linha.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    out[m[1]] = v;
  }
  return out;
}

const env = {
  ...lerEnv(path.join(agente, ".env")),
  ...lerEnv(path.join(etto, ".env")),
  ...lerEnv(path.join(etto, ".env.local")),
  // variável vazia no shell (ex.: `export ANTHROPIC_API_KEY=`) não pode apagar a do arquivo
  ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => v)),
};
if (!env.ANTHROPIC_API_KEY && env.LLM_API_KEY) env.ANTHROPIC_API_KEY = env.LLM_API_KEY;
if (!env.ANTHROPIC_API_KEY) {
  // aspas curvas ou lixo de copiar/colar: pega qualquer sk-ant-... dos arquivos
  for (const f of [
    path.join(etto, ".env.local"),
    path.join(etto, ".env"),
    path.join(etto, "..", ".env.local"),
    path.join(agente, ".env"),
  ]) {
    const k = existsSync(f) && lerTexto(f).match(/sk-ant-[A-Za-z0-9_-]{20,}/)?.[0];
    if (k) {
      env.ANTHROPIC_API_KEY = k;
      break;
    }
  }
}
console.log(
  env.ANTHROPIC_API_KEY
    ? `[eto] chave Anthropic encontrada (${env.ANTHROPIC_API_KEY.slice(0, 10)}...): chat com IA ligado.`
    : "[eto] SEM chave Anthropic: crie etto/.env.local com ANTHROPIC_API_KEY=sk-ant-... e reinicie.",
);
const porta = env.REVISA_PRECO_PORT || "8000";
const filhos = [];

const achados = [];
function pythonDoSistema() {
  const candidatos = win
    ? ["py", "python", "python3"]
    : ["python3.13", "python3.12", "python3.11", "python3", "python"];
  for (const cmd of candidatos) {
    const r = spawnSync(cmd, ["--version"], { encoding: "utf8" });
    const v = `${r.stdout}${r.stderr}`.match(/Python (\d+)\.(\d+)/);
    if (r.status !== 0 || !v) continue;
    achados.push(`${cmd} ${v[1]}.${v[2]}`);
    if (+v[1] > 3 || (+v[1] === 3 && +v[2] >= 11)) return cmd;
  }
  return null;
}

function rodar(cmd, args) {
  return new Promise((ok) => {
    const f = spawn(cmd, args, { cwd: agente, stdio: ["ignore", "pipe", "pipe"] });
    prefixar(f.stdout, "[agente]");
    prefixar(f.stderr, "[agente]");
    f.on("error", () => ok(false));
    f.on("exit", (c) => ok(c === 0));
  });
}

/** Cria o .venv e instala só o que a API precisa. Roda em paralelo ao Next. */
async function prepararAgente() {
  if (existsSync(py) && existsSync(marcador)) return true;
  console.log(
    "[agente] primeira execução: instalando o agente em segundo plano (~1 min). O painel já pode ser usado.",
  );
  if (!existsSync(py) && !(await rodar(sistema, ["-m", "venv", venv]))) return false;
  const reqs = existsSync(path.join(agente, "requirements-api.txt"))
    ? "requirements-api.txt"
    : "requirements.txt";
  if (!(await rodar(py, ["-m", "pip", "install", "-q", "--disable-pip-version-check", "-r", reqs])))
    return false;
  writeFileSync(marcador, new Date().toISOString());
  return true;
}

function prefixar(stream, rotulo) {
  let resto = "";
  stream.on("data", (chunk) => {
    const linhas = (resto + chunk).split(/\r?\n/);
    resto = linhas.pop() ?? "";
    for (const l of linhas) if (l.trim()) console.log(`${rotulo} ${l}`);
  });
}

function encerrar(codigo = 0) {
  for (const f of filhos) if (f.exitCode === null) f.kill("SIGTERM");
  process.exit(codigo);
}
process.on("SIGINT", () => encerrar(0));
process.on("SIGTERM", () => encerrar(0));

const sistema = existsSync(agente) ? pythonDoSistema() : null;
if (existsSync(agente) && !sistema && !existsSync(py))
  console.warn(
    `[agente] Python 3.11+ não encontrado (${achados.join(", ") || "nenhum Python no PATH"}): /revisar fica indisponível. Instale com: winget install -e --id Python.Python.3.12 e abra um terminal novo.`,
  );
const temAgente = existsSync(agente) && (Boolean(sistema) || existsSync(py));

if (temAgente)
  prepararAgente().then((pronto) => {
    if (!pronto) {
      console.warn("[agente] falha na instalação: /revisar fica indisponível (o resto funciona).");
      return;
    }
    const filho = spawn(py, ["-m", "uvicorn", "api:app", "--port", porta], {
      cwd: agente,
      env: {
        ...env,
        LLM_MODEL: env.LLM_MODEL || env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
        PYTHONUNBUFFERED: "1",
      },
    });
    prefixar(filho.stdout, "[agente]");
    prefixar(filho.stderr, "[agente]");
    filho.on(
      "exit",
      (c) => c && console.warn(`[agente] saiu com código ${c}; /revisar fica indisponível.`),
    );
    filhos.push(filho);
    if (!env.ANTHROPIC_API_KEY)
      console.warn("[agente] sem ANTHROPIC_API_KEY: o agente responde 'não configurado'.");
  });

const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const next = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(2)], {
  cwd: etto,
  stdio: "inherit",
  env: {
    ...process.env,
    ...(env.ANTHROPIC_API_KEY ? { ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY } : {}),
    ...(env.ANTHROPIC_MODEL ? { ANTHROPIC_MODEL: env.ANTHROPIC_MODEL } : {}),
    ...(temAgente && !env.REVISA_PRECO_URL
      ? { REVISA_PRECO_URL: `http://localhost:${porta}` }
      : {}),
  },
});
filhos.push(next);
next.on("exit", (c) => encerrar(c ?? 0));
