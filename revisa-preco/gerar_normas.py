"""Gera a base de normas `data/kb/base_normas.json` (Lei 14.133/2021, IN SEGES/ME 65/2021
e os documentos `.txt` que estão direto em `data/kb/`).

Reutiliza as funções de `data/normas_api.py` (script do usuário, carregado pelo caminho
com importlib e nunca alterado): `trechos_lei` e `trechos_docs` para a Lei e para
`data/kb/docs/`, e `baixar`, `html_para_texto` e `partir` para a IN 65/2021. Os `.txt` de
`data/kb/` são só lidos, no próprio lugar (o da IN 65 fica de fora: a versão oficial já entra).

Diferenças em relação a `normas_api.construir_base`: qualquer falha no download de uma
das normas interrompe a geração, a base é validada antes de gravar e a gravação é atômica
(arquivo temporário + `os.replace`), então uma falha nunca toca no JSON anterior.

Rodar (precisa de rede):
    python gerar_normas.py
"""

from __future__ import annotations

import http.client
import importlib.util
import json
import os
import re
import sys
import urllib.request
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from types import ModuleType

RAIZ = Path(__file__).resolve().parent
CAMINHO_NORMAS_API = RAIZ / "data" / "normas_api.py"
CAMINHO_BASE_NORMAS = RAIZ / "data" / "kb" / "base_normas.json"
FONTE_LEI = "Lei 14.133/2021"            # mesmo valor gravado por normas_api.trechos_lei
FONTE_IN65 = "IN SEGES/ME 65/2021"
URL_IN65 = ("https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/"
            "instrucoes-normativas/instrucao-normativa-seges-me-no-65-de-7-de-julho-de-2021")
FIM_IN65 = "Este conteúdo não substitui o publicado no Diário Oficial da União"
DIVISAO_ARTIGO = re.compile(r"\n\s*(?=Art\. ?\d+[ºo°]?[\.\-A-Z ])")   # mesma regra de trechos_lei
EXIGIDOS = {(FONTE_LEI, "art. 23"), (FONTE_IN65, "art. 5"), (FONTE_IN65, "art. 6")}
CHAVES_TRECHO = ("fonte", "referencia", "url", "tipo", "texto", "id")
FONTE_DOCS = "documentos internos (data/kb/docs)"
PASTA_KB = RAIZ / "data" / "kb"
URL_IN58 = ("https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/"
            "instrucoes-normativas/instrucao-normativa-seges-no-58-de-8-de-agosto-de-2022")
URL_IN81 = ("https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/"
            "instrucoes-normativas/instrucao-normativa-seges-me-no-81-de-25-de-novembro-de-2022")
DOCS_KB = {   # nome do arquivo em data/kb/ -> (fonte, tipo, url)
    "Decreto_Municipal_24954_2023_Florianopolis.txt":
        ("Decreto Municipal 24.954/2023 (Florianópolis)", "normativa", ""),
    "Edital_PE_459_2026_Florianopolis (1).txt":
        ("Edital PE 459/2026 (Florianópolis)", "documento interno", ""),
    "IN_SEGES_58_2022_ETP.txt": ("IN SEGES/ME 58/2022", "normativa", URL_IN58),
    "IN_SEGES_81_2022_Termo_de_Referencia.txt": ("IN SEGES/ME 81/2022", "normativa", URL_IN81),
}
ARQUIVOS_IGNORADOS = {"IN_SEGES_65_2021_Pesquisa_de_Precos.txt"}   # a IN 65 vem de URL_IN65
FONTE_KB = "documentos .txt de data/kb"
ESPACOS_LINHA = re.compile(r"[ \t\xa0]+")   # mesma compressão de normas_api.html_para_texto
MIN_CARACTERES_PEDACO = 80                  # trechos_docs descarta pedaços com até 80 caracteres
# O Planalto fecha a conexão sem resposta quando o User-Agent é só "Mozilla/5.0", que é o
# que normas_api.baixar envia (conferido em curl e urllib). Com o User-Agent completo de
# um navegador, responde 200.
USER_AGENT_NAVEGADOR = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                        "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
ESPACOS_HTML = re.compile(r"\s+")


def _html_para_texto_normalizado(html_para_texto_original):
    """Troca quebras de linha do código-fonte HTML por espaço antes do html_para_texto original.

    No HTML do Planalto a quebra de linha da fonte cai entre "Art." e o número
    ("Art. \\n\\t23."), e normas_api.html_para_texto preserva essas quebras: a regra de
    divisão de trechos_lei só achava 17 dos 194 artigos (sem o art. 23). Em HTML, a
    quebra da fonte é só espaço; as linhas do texto continuam vindo de <br>, </p> e </div>.
    """
    def html_para_texto(h):
        return html_para_texto_original(ESPACOS_HTML.sub(" ", h))
    return html_para_texto


def _baixar_com_reserva(baixar_original):
    """Tenta o `baixar` de normas_api; se a conexão falhar, repete com USER_AGENT_NAVEGADOR."""
    def baixar(url):
        try:
            return baixar_original(url)
        except (OSError, http.client.HTTPException):
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT_NAVEGADOR})
            with urllib.request.urlopen(req, timeout=60) as r:
                bruto = r.read()
            for cod in ("utf-8", "cp1252", "latin-1"):   # mesma ordem de normas_api.baixar
                try:
                    return bruto.decode(cod)
                except UnicodeDecodeError:
                    continue
            return bruto.decode("latin-1", "ignore")
    return baixar


@lru_cache(maxsize=1)
def carregar_normas_api() -> ModuleType:
    """Carrega `data/normas_api.py` pelo caminho, sem alterar o arquivo.

    Só o objeto do módulo em memória recebe o `baixar` com reserva e o `html_para_texto`
    normalizado; `trechos_lei` busca as duas funções nos globais do módulo, então passa a
    usá-las também.
    """
    if not CAMINHO_NORMAS_API.is_file():
        raise FileNotFoundError(f"não encontrei {CAMINHO_NORMAS_API}")
    spec = importlib.util.spec_from_file_location("normas_api", CAMINHO_NORMAS_API)
    if spec is None or spec.loader is None:
        raise ImportError(f"não consegui carregar {CAMINHO_NORMAS_API}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)   # roda carregar_precos(): inofensivo sem kb/dados_pncp_baliza.json
    mod.baixar = _baixar_com_reserva(mod.baixar)
    mod.html_para_texto = _html_para_texto_normalizado(mod.html_para_texto)
    return mod


def trechos_in65(na: ModuleType) -> list[dict]:
    """Baixa a IN SEGES/ME 65/2021 e divide do "Art. 1" até antes do aviso do DOU, por artigo."""
    texto = na.html_para_texto(na.baixar(URL_IN65))
    ini = texto.find("Art. 1")
    texto = texto[ini:] if ini >= 0 else texto
    fim = texto.find(FIM_IN65)
    texto = texto[:fim] if fim >= 0 else texto
    out = []
    for parte in DIVISAO_ARTIGO.split("\n" + texto):
        m = re.match(r"\s*Art\. ?(\d+)", parte)
        if not m:
            continue
        art = int(m.group(1))
        for i, pedaco in enumerate(na.partir(parte.strip())):
            out.append({"fonte": FONTE_IN65,
                        "referencia": f"art. {art}" + (f" (parte {i + 1})" if i else ""),
                        "url": URL_IN65, "tipo": "normativa", "texto": pedaco})
    return out


def dividir_por_artigo(na: ModuleType, texto: str) -> list[tuple[str, str]]:
    """(referencia, pedaço) com o recorte e a divisão de `trechos_in65`.

    Texto do "Art. 1" até antes do aviso do DOU (quando existe), dividido por DIVISAO_ARTIGO
    e cada artigo por `partir`. Antes, os espaços de cada linha são comprimidos como faz
    `html_para_texto` com a IN 65 e a quebra de página vira quebra de linha (o Decreto tem
    cabeçalho e rodapé de página no meio dos artigos). A contagem de partes é por número de
    artigo, para um artigo repetido no texto (redação original e nova redação, como o
    art. 24 do Decreto 24.954/2023) não gerar duas referências iguais.
    """
    texto = ESPACOS_LINHA.sub(" ", texto.replace("\f", "\n"))
    ini = texto.find("Art. 1")
    texto = texto[ini:] if ini >= 0 else texto
    fim = texto.find(FIM_IN65)
    texto = texto[:fim] if fim >= 0 else texto
    out: list[tuple[str, str]] = []
    pedacos_por_artigo: dict[int, int] = {}
    for parte in DIVISAO_ARTIGO.split("\n" + texto):
        m = re.match(r"\s*Art\. ?(\d+)", parte)
        if not m:
            continue
        art = int(m.group(1))
        for pedaco in na.partir(parte.strip()):
            i = pedacos_por_artigo.get(art, 0)
            pedacos_por_artigo[art] = i + 1
            out.append((f"art. {art}" + (f" (parte {i + 1})" if i else ""), pedaco))
    return out


def dividir_por_pagina(na: ModuleType, texto: str) -> list[tuple[str, str]]:
    """(referencia, pedaço) como `trechos_docs`: "p. N" com quebra de página, senão "trecho N".

    Cada página tem os espaços comprimidos e é dividida por `partir`; pedaços com até 80
    caracteres são descartados. Sem quebra de página, N conta os pedaços mantidos, a partir de 1.
    """
    paginado = "\f" in texto
    out: list[tuple[str, str]] = []
    for pag, pagina in enumerate(texto.split("\f"), 1):
        pagina = re.sub(r"[ \t]+", " ", pagina)
        for pedaco in na.partir(pagina):
            if len(pedaco) > MIN_CARACTERES_PEDACO:
                out.append((f"p. {pag}" if paginado else f"trecho {len(out) + 1}", pedaco))
    return out


def trechos_kb(na: ModuleType, pasta: Path = PASTA_KB) -> list[dict]:
    """Trechos dos `.txt` que estão direto em `pasta`, em ordem alfabética do nome.

    Os arquivos são só lidos, no próprio lugar; nada é escrito na pasta. Os de
    ARQUIVOS_IGNORADOS ficam de fora e os que não estão em DOCS_KB entram como
    documento interno, com o nome do arquivo como fonte (como em `trechos_docs`).
    """
    out: list[dict] = []
    for arq in sorted(pasta.glob("*.txt"), key=lambda p: p.name):   # sem subpastas
        if arq.name in ARQUIVOS_IGNORADOS or not arq.is_file():
            continue
        fonte, tipo, url = DOCS_KB.get(arq.name, (arq.stem.replace("_", " "), "documento interno", ""))
        try:
            texto = arq.read_text(encoding="utf-8", errors="ignore")
        except OSError as e:
            raise RuntimeError(f"{arq.name}: falha ao ler o documento ({e})") from e
        try:
            dividir = dividir_por_artigo if DIVISAO_ARTIGO.search("\n" + texto) else dividir_por_pagina
            pedacos = dividir(na, texto)
        except Exception as e:
            raise RuntimeError(f"{arq.name}: falha ao dividir o documento ({e})") from e
        out += [{"fonte": fonte, "referencia": ref, "url": url, "tipo": tipo, "texto": p}
                for ref, p in pedacos]
    return out


def validar_base(trechos: list[dict]) -> None:
    """Levanta ValueError citando a norma quando a base não está no formato esperado."""
    for i, t in enumerate(trechos):
        if not isinstance(t, dict):
            raise ValueError(f"trecho {i}: não é um objeto")
        fonte = t.get("fonte", "?")
        faltam = [c for c in CHAVES_TRECHO if c not in t]
        if faltam:
            raise ValueError(f"{fonte}: trecho {i} sem a(s) chave(s) {', '.join(faltam)}")
        if not isinstance(t["texto"], str) or not t["texto"].strip():
            raise ValueError(f"{fonte}: trecho {i} ({t['referencia']}) com texto vazio")
        if type(t["id"]) is not int or t["id"] != i:
            raise ValueError(f"{fonte}: trecho {i} com id {t['id']!r}, esperado {i}")
    presentes = {(t["fonte"], t["referencia"]) for t in trechos}
    ausentes: dict[str, list[str]] = {}
    for fonte, ref in sorted(EXIGIDOS - presentes):
        ausentes.setdefault(fonte, []).append(ref)
    if ausentes:
        raise ValueError("; ".join(f"{fonte}: a base não tem o trecho {', '.join(refs)}"
                                   for fonte, refs in ausentes.items()))


def montar_base(na: ModuleType) -> list[dict]:
    """Junta Lei, IN 65, `.txt` de data/kb e documentos internos, numera os ids e valida."""
    # Cada norma em seu próprio try: a mensagem de erro diz qual norma ou arquivo falhou.
    try:
        lei = na.trechos_lei()
    except Exception as e:
        raise RuntimeError(f"{FONTE_LEI}: falha ao baixar ou dividir a lei ({e})") from e
    try:
        in65 = trechos_in65(na)
    except Exception as e:
        raise RuntimeError(f"{FONTE_IN65}: falha ao baixar ou dividir a instrução normativa ({e})") from e
    try:
        kb = trechos_kb(na)
    except Exception as e:
        raise RuntimeError(f"{FONTE_KB}: {e}") from e   # e já começa com o nome do arquivo
    try:
        docs = na.trechos_docs()   # [] sem data/kb/docs/
    except Exception as e:
        raise RuntimeError(f"{FONTE_DOCS}: falha ao ler os documentos ({e})") from e
    trechos = lei + in65 + kb + docs
    for i, t in enumerate(trechos):
        t["id"] = i
    validar_base(trechos)
    return trechos


def gravar(trechos: list[dict], caminho: Path = CAMINHO_BASE_NORMAS) -> None:
    """Grava `{"criado_em", "trechos"}` em UTF-8, de forma atômica."""
    caminho.parent.mkdir(parents=True, exist_ok=True)
    tmp = caminho.with_suffix(".json.tmp")
    try:
        tmp.write_text(json.dumps({"criado_em": datetime.now().strftime("%Y-%m-%d %H:%M"),
                                   "trechos": trechos}, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, caminho)   # só depois da validação; falha não toca no arquivo anterior
    finally:
        tmp.unlink(missing_ok=True)


def contar_por_fonte(trechos: list[dict]) -> dict[str, int]:
    contagem: dict[str, int] = {}
    for t in trechos:
        contagem[t["fonte"]] = contagem.get(t["fonte"], 0) + 1
    return contagem


def main() -> int:
    """0 e contagens por fonte; 1 e mensagem no stderr em qualquer falha."""
    caminho = CAMINHO_BASE_NORMAS   # lido na chamada, para os testes poderem trocar o destino
    try:
        na = carregar_normas_api()
        trechos = montar_base(na)
        gravar(trechos, caminho)
    except Exception as e:
        print(f"Erro: {e}. A base de normas não foi gravada.", file=sys.stderr)
        return 1
    print(f"Base de normas gravada em {caminho}")
    for fonte, n in contar_por_fonte(trechos).items():
        print(f"  {fonte}: {n} trechos")
    print(f"  Total: {len(trechos)} trechos")
    return 0


if __name__ == "__main__":
    for fluxo in (sys.stdout, sys.stderr):
        if hasattr(fluxo, "reconfigure"):
            fluxo.reconfigure(encoding="utf-8")   # console do Windows
    sys.exit(main())
