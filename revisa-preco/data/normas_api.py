"""
Baliza Normas: base de conhecimento (leis, normativas e documentos internos da prefeitura)
+ assistente com IA que responde e redige citando o artigo ou o documento de origem.

Rodar:
    python normas_api.py                 (porta 8001)
    python normas_api.py --atualizar     (baixa de novo a Lei 14.133 e relê kb/docs)
    python normas_api.py teste "Quais elementos o ETP precisa ter?"

Com IA: defina ANTHROPIC_API_KEY antes. Sem chave, devolve os trechos mais relevantes.

Fontes da base:
    1. Lei 14.133/2021, baixada do Planalto e dividida por artigo (dado oficial).
    2. Tudo que estiver em kb/docs/ (.txt, e .pdf se o pacote pypdf estiver instalado):
       editais, decretos municipais, manuais e modelos internos da prefeitura.
       Já vem com o Edital PE 459/2026 de Florianópolis.

Endpoints (JSON, CORS liberado):
    GET  /saude
    GET  /fontes                       lista o que está na base
    POST /perguntar   {"pergunta": "..."}
    POST /redigir     {"secao": "Requisitos da contratação", "objeto": "aquisição de 158 notebooks", "contexto": "..."}

Só biblioteca padrão do Python.
"""

import html
import json
import math
import os
import re
import sys
import unicodedata
import urllib.request
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE = Path(__file__).parent / "kb"
DOCS = BASE / "docs"
INDICE = BASE / "base_normas.json"
MODEL = os.environ.get("MODEL", "claude-sonnet-5-5")
LEI_URL = "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm"

# ------------------------------------------------------------------ construção da base

def baixar(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        bruto = r.read()
    for cod in ("utf-8", "cp1252", "latin-1"):
        try:
            return bruto.decode(cod)
        except UnicodeDecodeError:
            continue
    return bruto.decode("latin-1", "ignore")


def html_para_texto(h):
    h = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", h)
    h = re.sub(r"(?is)<strike[^>]*>.*?</strike>", " ", h)   # texto revogado vem riscado no Planalto
    h = re.sub(r"(?i)<br\s*/?>|</p>|</div>", "\n", h)
    t = html.unescape(re.sub(r"<[^>]+>", " ", h))
    t = re.sub(r"[ \t\xa0]+", " ", t)
    return re.sub(r"\n\s*\n+", "\n", t)


def partir(texto, tamanho=1400):
    """Divide um texto longo em pedaços, quebrando em fim de linha."""
    pedacos, atual = [], ""
    for linha in texto.split("\n"):
        if len(atual) + len(linha) > tamanho and atual:
            pedacos.append(atual.strip())
            atual = ""
        atual += linha + "\n"
    if atual.strip():
        pedacos.append(atual.strip())
    return pedacos


def trechos_lei():
    texto = html_para_texto(baixar(LEI_URL))
    inicio = texto.find("Art. 1")
    texto = texto[inicio:] if inicio >= 0 else texto
    partes = re.split(r"\n\s*(?=Art\. ?\d+[ºo°]?[\.\-A-Z ])", "\n" + texto)
    out = []
    for p in partes:
        m = re.match(r"\s*Art\. ?(\d+)", p)
        if not m:
            continue
        art = int(m.group(1))
        for i, pedaco in enumerate(partir(p.strip())):
            out.append({"fonte": "Lei 14.133/2021", "referencia": f"art. {art}" + (f" (parte {i + 1})" if i else ""),
                        "url": f"{LEI_URL}#art{art}", "tipo": "lei", "texto": pedaco})
    return out


def ler_pdf(caminho):
    try:
        from pypdf import PdfReader
    except ImportError:
        print(f"  pulei {caminho.name}: instale pypdf (pip install pypdf) ou salve como .txt")
        return None
    return "\f".join((p.extract_text() or "") for p in PdfReader(str(caminho)).pages)


def trechos_docs():
    out = []
    for arq in sorted(DOCS.glob("*")):
        if arq.suffix.lower() == ".txt":
            t = arq.read_text(encoding="utf-8", errors="ignore")
        elif arq.suffix.lower() == ".pdf":
            t = ler_pdf(arq)
        else:
            continue
        if not t:
            continue
        nome = arq.stem.replace("_", " ")
        for pag, pagina in enumerate(t.split("\f"), 1):
            pagina = re.sub(r"[ \t]+", " ", pagina)
            for i, pedaco in enumerate(partir(pagina)):
                if len(pedaco) > 80:
                    out.append({"fonte": nome, "referencia": f"p. {pag}", "url": "", "tipo": "documento interno",
                                "texto": pedaco})
    return out


def construir_base():
    print("Construindo a base de conhecimento...")
    trechos = []
    try:
        lei = trechos_lei()
        print(f"  Lei 14.133/2021: {len(lei)} trechos")
        trechos += lei
    except Exception as e:
        print(f"  Não consegui baixar a Lei 14.133 ({e}). Sigo só com os documentos internos.")
    docs = trechos_docs()
    print(f"  Documentos internos: {len(docs)} trechos")
    trechos += docs
    for i, t in enumerate(trechos):
        t["id"] = i
    INDICE.write_text(json.dumps({"criado_em": datetime.now().strftime("%Y-%m-%d %H:%M"), "trechos": trechos},
                                 ensure_ascii=False), encoding="utf-8")
    return trechos

# ------------------------------------------------------------------ busca (BM25)

STOP = set("a o as os de da do das dos e em no na nos nas um uma uns umas para por com que se ser ou ao aos como mais menos "
           "sobre quando qual quais quem pode posso preciso devo deve isso este esta esse essa ja nao sim seu sua pelo pela "
           "art lei artigo".split())


def norm(s):
    return unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()


def tokens(s):
    return [t[:-1] if t.endswith("s") and len(t) > 4 else t
            for t in re.findall(r"[a-z0-9]+", norm(s)) if len(t) > 1 and t not in STOP]


class Indice:
    def __init__(self, trechos):
        self.t = trechos
        self.tf, self.len = [], []
        self.df = {}
        for x in trechos:
            tk = tokens(x["fonte"] + " " + x["referencia"] + " " + x["texto"])
            f = {}
            for w in tk:
                f[w] = f.get(w, 0) + 1
            self.tf.append(f)
            self.len.append(len(tk))
            for w in f:
                self.df[w] = self.df.get(w, 0) + 1
        self.media = sum(self.len) / max(1, len(self.len))

    def buscar(self, q, k=6, artigo=None):
        qt = set(tokens(q))
        n = len(self.t)
        res = []
        for i, f in enumerate(self.tf):
            s = 0.0
            for w in qt:
                c = f.get(w)
                if c:
                    idf = math.log(1 + (n - self.df[w] + 0.5) / (self.df[w] + 0.5))
                    s += idf * c * 2.2 / (c + 1.2 * (0.25 + 0.75 * self.len[i] / self.media))
            if artigo and self.t[i]["referencia"].startswith(f"art. {artigo}"):
                s += 50  # pergunta cita o artigo: ele vem primeiro
            if s > 0:
                res.append((s, i))
        res.sort(reverse=True)
        if not res:
            return []
        top = res[0][0]
        return [{**self.t[i], "relevancia": round(100 * s / top)} for s, i in res[:k]]

# ------------------------------------------------------------------ IA

def chamar_llm(system, user, max_tokens=1200):
    chave = os.environ.get("ANTHROPIC_API_KEY")
    if not chave:
        return None
    corpo = json.dumps({"model": MODEL, "max_tokens": max_tokens, "system": system,
                        "messages": [{"role": "user", "content": user}]}).encode()
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=corpo, method="POST", headers={
        "content-type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01"})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            d = json.loads(r.read())
        return "".join(b.get("text", "") for b in d.get("content", []))
    except Exception as e:
        print("Erro na IA:", e, file=sys.stderr)
        return None


def contexto(fontes):
    return "\n\n".join(f"[{i + 1}] {f['fonte']}, {f['referencia']}:\n{f['texto'][:3000]}" for i, f in enumerate(fontes))


SYS_PERGUNTA = """Você é o assistente de licitações e contratos da Prefeitura de Florianópolis.
Responda SOMENTE com base nos trechos numerados (Lei 14.133/2021, documentos internos da prefeitura e dados de preços homologados do PNCP).
Quando houver dados de preços, compare o valor de Florianópolis com a mediana, cite as compras mais parecidas com o link e diga se o valor merece revisão. Nunca conclua que houve sobrepreço: fale em indício a conferir.
Cite cada afirmação como [n]. Se os trechos não bastarem, diga claramente que não encontrou na base e não invente.
Não dê parecer jurídico definitivo: quando o tema exigir, recomende consultar a Procuradoria.
Português claro, até 180 palavras, sem markdown."""

SYS_REDIGIR = """Você redige seções de documentos de contratação (ETP, termo de referência) da Prefeitura de Florianópolis.
Use os trechos numerados como base legal e modelo de linguagem, citando-os como [n] quando se apoiar neles.
Regras: não invente preços (escreva [VALOR A PREENCHER COM FONTE OFICIAL]); não cite a Lei 8.666/1993; em compras de TI use requisitos técnicos mínimos e objetivos, sem marca; não escreva frases sobre você ou sobre o pedido.
Devolva só o texto da seção, até 250 palavras, sem markdown. Termine com: "Texto gerado com apoio de IA, sujeito à revisão do servidor responsável." """

ARTIGO = re.compile(r"art(?:igo|\.)?\s*(\d+)", re.I)

# ------------------------------------------------------------------ dados de preços do PNCP (kb/dados_pncp_baliza.json)

def brl(v):
    return "R$ " + f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def carregar_precos():
    arq = BASE / "dados_pncp_baliza.json"
    if not arq.exists():
        return []
    d = json.loads(arq.read_text(encoding="utf-8"))
    fichas = []
    for caso in d["casos"]:
        for c in caso["comparacoes"]:
            f, e = c["florianopolis"], c["estatistica"] or {}
            linhas = [f"{x['orgao']} ({x['uf']}): {brl(x['valor_homologado'])} - {x['descricao'][:90]} - {x['link']}"
                      for x in c["outros_orgaos"]]
            texto = (f"Item: {c['item']}. Florianópolis: {brl(f['valor_unitario'])} ({f['tipo_valor']}), "
                     f"quantidade {f['quantidade']} {f.get('unidade') or ''}. Compra de Florianópolis: {caso['compra_florianopolis']}. "
                     f"Outros órgãos (preços homologados no PNCP, consulta em {d['consultado_em']}): {e.get('n')} preços, "
                     f"menor {brl(e['menor'])}, mediana {brl(e['mediana'])}, maior {brl(e['maior'])}. "
                     f"Diferença de Florianópolis em relação à mediana: {c['diferenca_vs_mediana_pct']}%. "
                     f"Observação: {c['observacao']} Limitação: {d['limitacao']}\nCompras: " + "; ".join(linhas))
            fichas.append({"fonte": "PNCP - preços homologados", "referencia": f"{c['item']} ({caso['caso'][:40]})",
                           "url": caso["compra_florianopolis"], "tipo": "dados de preços", "texto": texto,
                           "chaves": norm(c["item"] + " " + f.get("descricao", ""))})
    return fichas


PRECOS = carregar_precos()
SINONIMOS = {"computador": ["microcomputador", "notebook", "estacao"], "notebook": ["notebook", "portatil"],
             "merenda": ["oleo", "farinha"], "alimento": ["oleo", "farinha"], "oleo": ["oleo"], "farinha": ["farinha"],
             "desktop": ["microcomputador", "estacao"], "pc": ["microcomputador"]}


def fichas_de_preco(q):
    qn = norm(q)
    termos = set(re.findall(r"[a-z]+", qn))
    alvo = set()
    for t in termos:
        for k, v in SINONIMOS.items():
            if t.startswith(k):
                alvo.update(v)
    if not alvo and not re.search(r"pre[cç]o|valor|custo|pag", qn):
        return []
    achadas = [f for f in PRECOS if any(a in f["chaves"] for a in alvo)] if alvo else PRECOS
    return [{**{k: v for k, v in f.items() if k != "chaves"}, "relevancia": 100} for f in achadas]


def perguntar(q):
    m = ARTIGO.search(q)
    fontes = fichas_de_preco(q) + INDICE_ATUAL.buscar(q, 5, m.group(1) if m else None)
    texto = chamar_llm(SYS_PERGUNTA, f"Trechos:\n{contexto(fontes)}\n\nPergunta: {q}")
    modo = "ia"
    if texto is None:
        modo = "busca"
        texto = ("Sem IA ligada. Trechos mais relevantes da base: " +
                 " ".join(f"[{i + 1}] {f['fonte']}, {f['referencia']}." for i, f in enumerate(fontes[:3]))) if fontes \
            else "Não encontrei nada sobre isso na base de conhecimento."
    return {"pergunta": q, "resposta": texto.strip(), "fontes": fontes, "modo": modo}


def redigir(secao, objeto, extra=""):
    fontes = fichas_de_preco(f"{secao} {objeto} {extra}") + INDICE_ATUAL.buscar(f"{secao} {objeto} {extra}", 5)
    texto = chamar_llm(SYS_REDIGIR, f"Trechos:\n{contexto(fontes)}\n\nSeção: {secao}\nObjeto: {objeto}\nContexto adicional: {extra}", 900)
    modo = "ia"
    if texto is None:
        modo = "modelo"
        texto = (f"{secao.upper()}\n[Rascunho sem IA] Objeto: {objeto}. Fundamentação sugerida: " +
                 "; ".join(f"{f['fonte']}, {f['referencia']}" for f in fontes[:3]) +
                 ". Texto sujeito à revisão do servidor responsável.")
    return {"secao": secao, "objeto": objeto, "texto": texto.strip(), "fontes": fontes, "modo": modo}

# ------------------------------------------------------------------ servidor

class H(BaseHTTPRequestHandler):
    def _env(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_OPTIONS(self):
        self._env(204, {})

    def do_GET(self):
        if self.path.startswith("/saude"):
            return self._env(200, {"ok": True, "ia": bool(os.environ.get("ANTHROPIC_API_KEY")), "trechos": len(INDICE_ATUAL.t)})
        if self.path.startswith("/fontes"):
            cont = {}
            for t in INDICE_ATUAL.t:
                cont[t["fonte"]] = cont.get(t["fonte"], 0) + 1
            return self._env(200, {"fontes": [{"fonte": k, "trechos": v} for k, v in cont.items()]})
        self._env(404, {"erro": "rota não encontrada"})

    def do_POST(self):
        try:
            p = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
            if self.path.startswith("/perguntar"):
                q = str(p.get("pergunta", "")).strip()
                if not q:
                    return self._env(400, {"erro": "Informe a pergunta"})
                return self._env(200, perguntar(q))
            if self.path.startswith("/redigir"):
                if not p.get("secao") or not p.get("objeto"):
                    return self._env(400, {"erro": "Informe secao e objeto"})
                return self._env(200, redigir(str(p["secao"]), str(p["objeto"]), str(p.get("contexto", ""))))
            self._env(404, {"erro": "rota não encontrada"})
        except Exception as e:
            self._env(500, {"erro": f"falha interna: {e}"})

    def log_message(self, fmt, *a):
        print("[normas]", fmt % a)


def carregar(atualizar=False):
    if atualizar or not INDICE.exists():
        trechos = construir_base()
    else:
        trechos = json.loads(INDICE.read_text(encoding="utf-8"))["trechos"]
        if not any(t["tipo"] == "lei" for t in trechos):
            print("A base ainda não tem a Lei 14.133. Tentando baixar...")
            trechos = construir_base()
    return Indice(trechos)


if __name__ == "__main__":
    INDICE_ATUAL = carregar("--atualizar" in sys.argv)
    if len(sys.argv) > 2 and sys.argv[1] == "teste":
        r = perguntar(sys.argv[2])
        print(r["resposta"], "\n")
        for i, f in enumerate(r["fontes"], 1):
            print(f"[{i}] {f['fonte']}, {f['referencia']} ({f['relevancia']}%)")
        sys.exit()
    porta = int(os.environ.get("PORT", 8001))
    print(f"Baliza Normas em http://localhost:{porta} | {len(INDICE_ATUAL.t)} trechos | IA {'ligada' if os.environ.get('ANTHROPIC_API_KEY') else 'desligada'}")
    ThreadingHTTPServer(("0.0.0.0", porta), H).serve_forever()
