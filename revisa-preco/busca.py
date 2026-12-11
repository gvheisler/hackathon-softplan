"""Ferramentas de busca do agente de precificação (Fase 3A, pivô).

Este módulo concentra as ferramentas `buscar_precos` (preços homologados de
notebooks, com prioridade para SC) e `buscar_normas` (trechos da Lei 14.133/2021
e da IN SEGES/ME 65/2021). Não depende de Streamlit nem do LLM.

Carregador da Base_Notebooks (Requisito 28, critérios 6 a 9):

- `carregar_notebooks` lê só `data/notebooks_limpo.csv` (a cópia sem dados de
  fornecedor gerada por `python limpar_notebooks.py`) e só as colunas de
  `COLUNAS_BASE`. Recusa arquivo com coluna cujo nome contém "fornecedor" ou
  "cpf" e nunca abre `data/notebooks_pncp.csv`.
- Ficam só as linhas com status "valido", data de resultado válida (AAAA-MM-DD
  de 2021-04-01 até a data do carregamento), valor unitário finito maior que
  zero e link público do PNCP.
- `BaseNotebooks` guarda o DataFrame filtrado, o índice TF-IDF sobre
  `descricao_norm` e os atributos das linhas já convertidos.

Busca de preços (Requisito 29):

- `extrair_atributos` tira da consulta cpu, geracao, ram_gb, ssd_gb e tela_pol.
- `BaseNotebooks.scores` combina TF-IDF e atributos iguais; são similares as
  linhas com score ≥ `LIMIAR_PRECOS`.
- `buscar_precos` usa o Escopo "SC" quando SC tem pelo menos `MIN_AMOSTRAS`
  similares (senão "nacional"), calcula as estatísticas (`calcular_estatisticas`)
  e avalia o preço de referência (`avaliar`).

Busca de normas (Requisito 30):

- `obter_indice_normas` só lê `data/kb/base_normas.json` (gerado por
  `python gerar_normas.py`) e monta, uma vez por processo, o índice BM25
  `Indice` de `data/normas_api.py`, carregado por `gerar_normas.carregar_normas_api`.
- `buscar_normas` repassa ao índice o artigo citado na pergunta (expressão
  `ARTIGO` do mesmo módulo) e devolve os trechos com fonte, referencia, url,
  texto e relevancia.
"""

from __future__ import annotations

import json
import math
import re
from datetime import date
from functools import lru_cache
from pathlib import Path
from types import ModuleType
from typing import Any, Iterable, Sequence

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel

import gerar_normas
from dados import normalizar_descricao

# ---------------------------------------------------------------------------
# Constantes (Componente 8 do design)
# ---------------------------------------------------------------------------

RAIZ = Path(__file__).parent
CAMINHO_LIMPO = RAIZ / "data" / "notebooks_limpo.csv"
COLUNAS_BASE = ("id", "orgao", "uf", "municipio", "data_resultado", "descricao", "cpu", "geracao",
                "ram_gb", "ssd_gb", "tela_pol", "valor_unitario", "link", "status")   # lista fechada
COLUNAS_PROIBIDAS = ("fornecedor", "cpf")
CAMPOS_CANDIDATO_PRECOS = ("id", "descricao", "orgao", "municipio", "uf", "data_resultado",
                           "valor_unitario", "cpu", "geracao", "ram_gb", "ssd_gb", "tela_pol",
                           "score", "link")
K_MAX, K_NORMAS_PADRAO, K_NORMAS_MAX = 20, 5, 10
MIN_AMOSTRAS, FATOR_IQR = 3, 1.5
LIMIAR_PRECOS, PESO_TFIDF = 0.25, 0.5
DATA_MINIMA = date(2021, 4, 1)   # publicação da Lei 14.133/2021
LINK_PNCP = re.compile(r"^https://pncp\.gov\.br/app/editais/\d{14}/\d+/\d+$", re.ASCII)
MAX_DESCRICAO, MAX_TEXTO_NORMA = 300, 1500
CAMINHO_BASE_NORMAS = RAIZ / "data" / "kb" / "base_normas.json"

# Atributos estruturados e as colunas em que o carregador guarda o valor
# convertido de cada linha (as colunas originais ficam como texto, para a saída).
ATRIBUTOS = ("cpu", "geracao", "ram_gb", "ssd_gb", "tela_pol")
COLUNA_ATRIBUTO = {a: f"attr_{a}" for a in ATRIBUTOS}
COMANDO_LIMPEZA = "python limpar_notebooks.py"
COMANDO_NORMAS = "python gerar_normas.py"

_DATA_ISO = re.compile(r"\d{4}-\d{2}-\d{2}", re.ASCII)

# Família do processador: a primeira regra que casar, nesta ordem (tabela de
# extração de atributos do design).
_REGRAS_CPU = (
    (re.compile(r"\b(?:core )?(i[3579])\b"), "{}"),
    (re.compile(r"\bultra ?([579])\b"), "ultra {}"),
    (re.compile(r"\bryzen ?([3579])\b"), "ryzen {}"),
    (re.compile(r"\b(celeron|pentium|athlon)\b"), "{}"),
)


# ---------------------------------------------------------------------------
# Conversões de valores das linhas
# ---------------------------------------------------------------------------

def _texto(valor: Any) -> str:
    """Converte um valor de célula em texto; None, NaN, pd.NA e NaT viram ""."""
    if isinstance(valor, str):
        return valor
    try:
        if pd.isna(valor):
            return ""
    except (TypeError, ValueError):   # valores sem teste de nulo escalar
        pass
    return str(valor)


def _numero(valor: Any) -> float | None:
    """Número finito maior que zero (ponto ou vírgula decimal) ou None."""
    s = _texto(valor).strip().replace(",", ".")
    if not s:
        return None
    try:
        x = float(s)
    except ValueError:
        return None
    return x if math.isfinite(x) and x > 0 else None


def _inteiro(valor: Any) -> int | None:
    """Inteiro maior que zero ("13" ou "13.0") ou None."""
    x = _numero(valor)
    return int(x) if x is not None and x.is_integer() else None


def familia_cpu(texto_norm: str | None) -> str | None:
    """Família do processador em um texto já normalizado.

    "core i5 1334u" -> "i5"; "core ultra 7 155h" -> "ultra 7";
    "amd ryzen 5 7520u" -> "ryzen 5"; "celeron" -> "celeron". Sem família
    reconhecida, devolve None.
    """
    if not isinstance(texto_norm, str) or not texto_norm:
        return None
    for padrao, forma in _REGRAS_CPU:
        m = padrao.search(texto_norm)
        if m:
            return forma.format(m.group(1))
    return None


def data_valida(texto: Any, hoje: date | None = None) -> bool:
    """Data de resultado válida: texto AAAA-MM-DD que forma uma data real de
    calendário entre `DATA_MINIMA` (2021-04-01) e `hoje`, inclusive.

    O pandas 3 aceita datas como "0006-06-17" e "1858-11-17" sem erro, por isso
    a validade é conferida aqui. `hoje` padrão: a data do sistema.
    """
    if not isinstance(texto, str) or not _DATA_ISO.fullmatch(texto):
        return False
    try:
        d = date.fromisoformat(texto)
    except ValueError:   # "2026-02-30", "2026-13-01" etc.
        return False
    return DATA_MINIMA <= d <= (hoje or date.today())


# ---------------------------------------------------------------------------
# Extração de atributos da consulta (Requisito 29, critério 2)
# ---------------------------------------------------------------------------

RAM_MAX_GB = 64              # maior memória RAM aceita na regra de reserva
ARMAZENAMENTO_MIN_GB = 120   # menor armazenamento aceito na regra de reserva
GB_POR_TB = 1024
TOLERANCIA_TELA = 0.1        # polegadas

# Regras da tabela de extração do design. Em cada tupla vale a primeira
# expressão que casar; o grupo 1 é sempre o número.
_GERACAO = re.compile(r"\b(\d{1,2})a? ?(?:geracao|ger|gen)\b")
_MODELO_INTEL = re.compile(r"\bi[3579] (\d{4,5})[a-z]{0,2}\b")
_RAM = (re.compile(r"\b(?:ram|memoria(?: ram)?)(?: de)? (\d{1,3})gb\b"),
        re.compile(r"\b(\d{1,3})gb(?: de)? (?:ram|memoria)\b"))
_ARMAZENAMENTO = (re.compile(r"\b(?:ssd|nvme|emmc|armazenamento)(?: de)? (\d{1,4})(gb|tb)\b"),
                  re.compile(r"\b(\d{1,4})(gb|tb)(?: de)? (?:ssd|nvme|emmc)\b"))
_TAMANHO = re.compile(r"\b(\d{1,4})(gb|tb)\b")   # todo valor em GB ou TB, para as reservas
_TELA = (re.compile(r"\b(1[0-8](?:\.\d)?)pol\b"),
         re.compile(r"\btela(?: de)? (1[0-8](?:\.\d)?)\b"))

_Span = tuple[int, int]


def _em_gb(numero: str, unidade: str = "gb") -> float:
    return float(numero) * (GB_POR_TB if unidade == "tb" else 1)


def _geracao(s: str) -> int | None:
    """"13a geracao" -> 13; senão, pelo modelo Intel: "i5 1235u" -> 12,
    "i7 13620h" -> 13 (5 dígitos), "i5 8250u" -> 8."""
    m = _GERACAO.search(s)
    if m:
        g = int(m.group(1))
        return g if g > 0 else None
    m = _MODELO_INTEL.search(s)
    if m:
        modelo = m.group(1)
        g = int(modelo[:2] if len(modelo) == 5 or modelo.startswith("1") else modelo[0])
        return g if g > 0 else None
    return None


def _explicitos(padroes: Sequence[re.Pattern], s: str) -> list[tuple[float, _Span]]:
    """Casamentos das regras explícitas (valor em GB, posição do número), na
    ordem das regras e, dentro de cada regra, na ordem do texto. Zeros ficam fora."""
    out = []
    for padrao in padroes:
        for m in padrao.finditer(s):
            valor = _em_gb(m.group(1), m.group(2) if padrao.groups >= 2 else "gb")
            if valor > 0:
                out.append((valor, m.span(1)))
    return out


def _primeiro(casamentos: list[tuple[float, _Span]],
              evitar: set[_Span]) -> tuple[float | None, _Span | None]:
    """Primeiro casamento cujo número não está em `evitar`."""
    return next(((v, p) for v, p in casamentos if p not in evitar), (None, None))


def _tamanhos(s: str, evitar: _Span | None) -> list[tuple[float, str, _Span]]:
    """Todos os valores em GB ou TB do texto (valor em GB, unidade, posição),
    exceto o da posição `evitar` e os zeros."""
    out = []
    for m in _TAMANHO.finditer(s):
        valor = _em_gb(m.group(1), m.group(2))
        if valor > 0 and m.span(1) != evitar:
            out.append((valor, m.group(2), m.span(1)))
    return out


def extrair_atributos(texto_norm: str | None) -> dict:
    """Atributos estruturados de uma descrição de notebook.

    Devolve `{"cpu", "geracao", "ram_gb", "ssd_gb", "tela_pol"}`, com None para os
    ausentes: cpu é a família (`familia_cpu`), geracao é int e os demais são
    float (armazenamento em GB, TB × 1024). Espera texto normalizado por
    `dados.normalizar_descricao`; como a normalização é idempotente, o texto é
    normalizado de novo aqui e a função também aceita a descrição original.

    "notebook i5 8GB SSD 256GB" -> cpu "i5", ram_gb 8.0, ssd_gb 256.0.

    Um mesmo número nunca vira RAM e armazenamento. Se ele casa com as duas
    regras explícitas (por exemplo, o 8 de "256gb ssd 8gb ram", que casa com
    "ssd 8gb" e com "8gb ram"), fica com o armazenamento quando vale pelo menos
    120 GB e com a RAM nos demais casos.

    Regras de reserva, quando nenhuma expressão explícita casa: o armazenamento é
    o maior valor ≥ 120 GB ou em TB que não é a RAM explícita; a RAM é o menor
    valor em GB ≤ 64 que não foi usado como armazenamento.
    """
    s = normalizar_descricao(texto_norm)
    em_ssd, em_ram = _explicitos(_ARMAZENAMENTO, s), _explicitos(_RAM, s)
    ambiguos = {p for _, p in em_ssd} & {p for _, p in em_ram}
    do_ssd = {p for v, p in em_ssd if p in ambiguos and v >= ARMAZENAMENTO_MIN_GB}
    ssd, pos_ssd = _primeiro(em_ssd, ambiguos - do_ssd)
    ram, pos_ram = _primeiro(em_ram, do_ssd | {pos_ssd})
    if ssd is None:
        reserva = [(v, p) for v, u, p in _tamanhos(s, pos_ram)
                   if u == "tb" or v >= ARMAZENAMENTO_MIN_GB]
        if reserva:
            ssd, pos_ssd = max(reserva, key=lambda t: t[0])
    if ram is None:
        reserva = [v for v, u, _ in _tamanhos(s, pos_ssd) if u == "gb" and v <= RAM_MAX_GB]
        if reserva:
            ram = min(reserva)
    tela = None
    for padrao in _TELA:
        m = padrao.search(s)
        if m:
            tela = float(m.group(1))
            break
    return {"cpu": familia_cpu(s), "geracao": _geracao(s), "ram_gb": ram, "ssd_gb": ssd,
            "tela_pol": tela}


# ---------------------------------------------------------------------------
# Carregamento da Base_Notebooks (Requisito 28, critérios 6 a 9)
# ---------------------------------------------------------------------------

def _rotulo(caminho: Path) -> str:
    """Caminho para mensagens: relativo à raiz do projeto ou só o nome do arquivo,
    sem expor o caminho absoluto da máquina."""
    try:
        return caminho.resolve().relative_to(RAIZ.resolve()).as_posix()
    except (ValueError, OSError):
        return caminho.name


def colunas_proibidas(colunas: Iterable[Any]) -> list[str]:
    """Nomes de coluna que contêm "fornecedor" ou "cpf", sem distinção de maiúsculas."""
    return [str(c) for c in colunas
            if any(p in str(c).lower() for p in COLUNAS_PROIBIDAS)]


def _verificar_colunas(colunas: Sequence[Any], rotulo: str) -> None:
    """ValueError se há coluna proibida ou se falta alguma coluna de COLUNAS_BASE."""
    proibidas = colunas_proibidas(colunas)
    if proibidas:
        raise ValueError(
            f"base de notebooks recusada ({rotulo}): coluna proibida {', '.join(proibidas)}; "
            f"use a cópia limpa gerada por {COMANDO_LIMPEZA}")
    nomes = {str(c) for c in colunas}
    ausentes = [c for c in COLUNAS_BASE if c not in nomes]
    if ausentes:
        raise ValueError(
            f"base de notebooks inválida ({rotulo}): faltam as colunas {', '.join(ausentes)}; "
            f"rode {COMANDO_LIMPEZA}")


def preparar_notebooks(df: pd.DataFrame, hoje: date | None = None) -> pd.DataFrame:
    """Filtra e prepara um DataFrame no formato da cópia limpa.

    Usada por `carregar_notebooks` depois da leitura e útil para montar bases
    sintéticas em memória. Recusa coluna proibida (ValueError), mantém só as
    colunas de `COLUNAS_BASE` (como texto) e só as linhas com status "valido",
    data de resultado válida, valor unitário finito maior que zero e link do
    PNCP; as demais são descartadas sem interromper o carregamento.

    Acrescenta `descricao_norm` (`dados.normalizar_descricao`) e as colunas de
    `COLUNA_ATRIBUTO` com os atributos convertidos: cpu vira família
    (`familia_cpu`), geracao vira int e ram_gb, ssd_gb e tela_pol viram float,
    com vazio ou texto inválido como None. `valor_unitario` vira float e o
    índice é refeito (0..n-1).
    """
    _verificar_colunas(list(df.columns), "DataFrame")
    hoje = hoje or date.today()

    base = pd.DataFrame({c: df[c].map(_texto) for c in COLUNAS_BASE}).reset_index(drop=True)
    base = base.astype(str)

    valor = pd.to_numeric(base["valor_unitario"], errors="coerce").astype("float64").to_numpy()
    with np.errstate(invalid="ignore"):
        valor_ok = np.isfinite(valor) & (valor > 0)
    mascara = (
        (base["status"] == "valido").to_numpy(dtype=bool)
        & np.array([data_valida(s, hoje) for s in base["data_resultado"]], dtype=bool)
        & valor_ok
        & np.array([LINK_PNCP.fullmatch(s) is not None for s in base["link"]], dtype=bool)
    )

    out = base.loc[mascara].reset_index(drop=True)
    out["valor_unitario"] = valor[mascara]
    out["descricao_norm"] = pd.Series([normalizar_descricao(s) for s in out["descricao"]],
                                      dtype=str, index=out.index)
    out[COLUNA_ATRIBUTO["cpu"]] = pd.Series(
        [familia_cpu(normalizar_descricao(s)) for s in out["cpu"]], dtype=object, index=out.index)
    out[COLUNA_ATRIBUTO["geracao"]] = pd.Series(
        [_inteiro(s) for s in out["geracao"]], dtype=object, index=out.index)
    for a in ("ram_gb", "ssd_gb", "tela_pol"):
        out[COLUNA_ATRIBUTO[a]] = pd.Series(
            [_numero(s) for s in out[a]], dtype=object, index=out.index)
    return out


def carregar_notebooks(caminho: Path | str = CAMINHO_LIMPO, hoje: date | None = None) -> pd.DataFrame:
    """Lê a cópia limpa da base de notebooks e devolve a Base_Notebooks filtrada.

    - `FileNotFoundError` com o comando `python limpar_notebooks.py` se o arquivo
      não existe.
    - `ValueError` se o cabeçalho tem coluna com "fornecedor" ou "cpf" (citando a
      coluna), se falta coluna de `COLUNAS_BASE` ou se o arquivo não pode ser lido.
      O cabeçalho é conferido antes da leitura das linhas.
    - Lê só `COLUNAS_BASE` (`usecols`, `dtype=str`, `na_filter=False`) e aplica
      `preparar_notebooks`. O arquivo não é alterado.
    """
    caminho = Path(caminho)
    rotulo = _rotulo(caminho)
    opcoes = {"encoding": "utf-8-sig"}
    try:
        cabecalho = list(pd.read_csv(caminho, nrows=0, **opcoes).columns)
    except FileNotFoundError:
        raise FileNotFoundError(
            f"base de notebooks não encontrada ({rotulo}); rode {COMANDO_LIMPEZA}") from None
    except (OSError, ValueError) as e:   # vazio, CSV malformado, codificação inválida
        raise ValueError(
            f"não foi possível ler a base de notebooks ({rotulo}); rode {COMANDO_LIMPEZA}") from e
    _verificar_colunas(cabecalho, rotulo)
    try:
        df = pd.read_csv(caminho, usecols=list(COLUNAS_BASE), dtype=str, na_filter=False, **opcoes)
    except FileNotFoundError:
        raise FileNotFoundError(
            f"base de notebooks não encontrada ({rotulo}); rode {COMANDO_LIMPEZA}") from None
    except (OSError, ValueError) as e:
        raise ValueError(
            f"não foi possível ler a base de notebooks ({rotulo}); rode {COMANDO_LIMPEZA}") from e
    return preparar_notebooks(df[list(COLUNAS_BASE)], hoje)


# ---------------------------------------------------------------------------
# Índice TF-IDF e base em memória
# ---------------------------------------------------------------------------

class IndiceTfidf:
    """Similaridade por cosseno entre uma consulta e as descrições normalizadas.

    Mesma configuração do `IndiceSimilaridade` do Componente 3 do design. Base
    vazia ou sem nenhum termo (vocabulário vazio) dá similaridade 0 para tudo.
    """

    def __init__(self, textos_normalizados: Sequence[str]) -> None:
        textos = list(textos_normalizados)
        self.n = len(textos)
        self.vetorizador: TfidfVectorizer | None = TfidfVectorizer(
            ngram_range=(1, 2), sublinear_tf=True, token_pattern=r"[a-z0-9][a-z0-9.]*")
        try:
            self.matriz = self.vetorizador.fit_transform(textos)   # linhas com norma L2
        except ValueError:   # vocabulário vazio
            self.vetorizador, self.matriz = None, None

    def similaridade(self, consulta_normalizada: str) -> np.ndarray:
        """Vetor (N,) com valores em [0, 1], na ordem das linhas da base."""
        if self.vetorizador is None:
            return np.zeros(self.n)
        v = self.vetorizador.transform([consulta_normalizada or ""])
        return np.clip(linear_kernel(v, self.matriz).ravel(), 0.0, 1.0)


class BaseNotebooks:
    """Base_Notebooks em memória: DataFrame filtrado, índice TF-IDF e atributos.

    `df` vem de `carregar_notebooks` ou `preparar_notebooks`. Atributos
    pré-calculados, na ordem das linhas:

    - `uf`: array de texto com a UF sem espaços e em maiúsculas;
    - `atributos["cpu"]`: array de objetos com a família ou None;
    - `atributos["geracao"|"ram_gb"|"ssd_gb"|"tela_pol"]`: arrays float64 com NaN
      quando o valor está ausente, de modo que toda comparação com atributo
      ausente dá falso.
    """

    def __init__(self, df: pd.DataFrame) -> None:
        faltam = [c for c in ("uf", "descricao_norm", *COLUNA_ATRIBUTO.values()) if c not in df.columns]
        if faltam:
            raise ValueError(f"DataFrame sem as colunas {', '.join(faltam)}; "
                             "use carregar_notebooks ou preparar_notebooks")
        self.df = df.reset_index(drop=True)
        self.indice = IndiceTfidf(self.df["descricao_norm"].tolist())
        self.uf = np.array([_texto(u).strip().upper() for u in self.df["uf"]], dtype=str)
        self.atributos: dict[str, np.ndarray] = {
            "cpu": np.array(list(self.df[COLUNA_ATRIBUTO["cpu"]]), dtype=object)}
        for a in ATRIBUTOS[1:]:
            self.atributos[a] = np.array(
                [np.nan if v is None else float(v) for v in self.df[COLUNA_ATRIBUTO[a]]],
                dtype=float)

    def __len__(self) -> int:
        return len(self.df)

    def igual(self, atributo: str, valor: Any) -> np.ndarray:
        """Vetor booleano (N,): a linha tem o atributo igual a `valor`.

        cpu, geracao, ram_gb e ssd_gb comparam por igualdade; tela_pol aceita
        diferença de até `TOLERANCIA_TELA` polegada. Atributo ausente na linha
        (None ou NaN) dá False.
        """
        coluna = self.atributos[atributo]
        if valor is None:
            return np.zeros(len(self), dtype=bool)
        if atributo == "cpu":
            return np.array([x == valor for x in coluna], dtype=bool)
        v = float(valor)
        if atributo == "tela_pol":
            return np.abs(coluna - v) <= TOLERANCIA_TELA + 1e-9   # folga para o erro de ponto flutuante
        return coluna == v

    def scores(self, consulta_norm: str, atributos: dict) -> np.ndarray:
        """Score (N,) em [0, 1] de cada linha para a consulta (Requisito 29, critério 3).

        Sem atributos na consulta: a similaridade TF-IDF. Com atributos:
        `PESO_TFIDF · tfidf + (1 − PESO_TFIDF) · iguais ÷ atributos da consulta`.
        """
        tfidf = self.indice.similaridade(consulta_norm)
        presentes = {a: v for a, v in atributos.items() if a in ATRIBUTOS and v is not None}
        if not presentes:
            return tfidf
        iguais = np.zeros(len(self))
        for a, v in presentes.items():
            iguais += self.igual(a, v)
        return np.clip(PESO_TFIDF * tfidf + (1 - PESO_TFIDF) * iguais / len(presentes), 0.0, 1.0)

    def candidato(self, i: int, score: float) -> dict:
        """Linha `i` como candidato: só `CAMPOS_CANDIDATO_PRECOS`, na mesma ordem.

        Descrição cortada em `MAX_DESCRICAO` caracteres, UF em maiúsculas,
        `valor_unitario` float e score com 4 casas. cpu, geracao, ram_gb, ssd_gb e
        tela_pol saem como texto da base ("" vira None em `serializavel`).
        """
        i = int(i)
        linha = self.df.iloc[i]
        especiais = {"descricao": _texto(linha["descricao"])[:MAX_DESCRICAO],
                     "uf": str(self.uf[i]),
                     "valor_unitario": float(linha["valor_unitario"]),
                     "score": round(float(score), 4)}
        return {c: especiais[c] if c in especiais else _texto(linha[c])
                for c in CAMPOS_CANDIDATO_PRECOS}


@lru_cache(maxsize=1)
def obter_base_notebooks() -> BaseNotebooks:
    """Base_Notebooks de `data/notebooks_limpo.csv`, carregada uma vez por processo.

    Erros (`FileNotFoundError`, `ValueError`) não ficam no cache: depois de rodar
    `python limpar_notebooks.py`, a chamada seguinte carrega a base.
    """
    return BaseNotebooks(carregar_notebooks())


# ---------------------------------------------------------------------------
# Saída serializável (Requisito 29, critério 12)
# ---------------------------------------------------------------------------

def serializavel(valor: Any) -> Any:
    """Converte uma saída de ferramenta em algo que `json.dumps(allow_nan=False)` aceita.

    Dicionários, listas e tuplas são percorridos recursivamente (tuplas e arrays
    numpy viram listas; listas vazias continuam listas). Tipos numpy viram tipos
    Python. NaN, ±inf, None, pd.NA, NaT e texto vazio ou só com espaços viram None.
    """
    if isinstance(valor, dict):
        return {(k.item() if isinstance(k, np.generic) else k): serializavel(v)
                for k, v in valor.items()}
    if isinstance(valor, (list, tuple)):
        return [serializavel(v) for v in valor]
    if isinstance(valor, np.ndarray):
        return [serializavel(v) for v in valor.tolist()]
    if isinstance(valor, np.generic):
        valor = valor.item()
    if valor is None or valor is pd.NA or valor is pd.NaT:
        return None
    if isinstance(valor, float):
        return valor if math.isfinite(valor) else None
    if isinstance(valor, str):
        return valor if valor.strip() else None
    return valor


# ---------------------------------------------------------------------------
# Estatísticas e avaliação (Requisito 29, critérios 8 e 9)
# ---------------------------------------------------------------------------

METODO_QUARTIL = "numpy.percentile linear"
MSG_SEM_SIMILARES = "nenhum notebook similar encontrado na base"

# Mensagem de cada classificação (status, nível) do Requisito 11.
MENSAGENS = {
    ("coerente", "ok"):
        "Preço de referência dentro da faixa Q1–Q3 das compras similares.",
    ("acima", "revisar"):
        "Preço de referência acima de Q3, mas dentro do limite superior do IQR "
        "(Q3 + 1,5·IQR). Revise a pesquisa de preços.",
    ("acima", "alerta_forte"):
        "Preço de referência acima do limite superior do IQR (Q3 + 1,5·IQR). "
        "Há risco de sobrepreço; revise a pesquisa de preços.",
    ("abaixo", "revisar"):
        "Preço de referência abaixo de Q1, mas dentro do limite inferior do IQR "
        "(Q1 − 1,5·IQR). Confira a especificação e a pesquisa de preços.",
    ("abaixo", "alerta_forte"):
        "Preço de referência abaixo do limite inferior do IQR (Q1 − 1,5·IQR). "
        "Há risco de preço inexequível ou de licitação deserta.",
}


def como_preco(valor: Any) -> float | None:
    """Número finito maior que zero como float, ou None (bool, texto não
    numérico, 0, negativo, NaN e ±inf viram None)."""
    if isinstance(valor, bool):
        return None
    try:
        x = float(valor)
    except (TypeError, ValueError):
        return None
    return x if math.isfinite(x) and x > 0 else None


def calcular_estatisticas(candidatos: Sequence[dict]) -> dict:
    """Estatísticas dos `valor_unitario` dos candidatos (Requisito 29, critério 8).

    Usa só valores finitos maiores que zero. Q1, mediana e Q3 são os percentis
    25, 50 e 75 de `numpy.percentile` (método linear). Outlier é o valor
    estritamente fora de [Q1 − 1,5·IQR, Q3 + 1,5·IQR], decidido antes do
    arredondamento; cada um traz id, valor_unitario, link e tipo ("acima" ou
    "abaixo"). Os números saem com 2 casas. Com n = 0: `{"n": 0, "outliers": []}`.
    """
    amostras = [(c, x) for c in candidatos
                if (x := como_preco(c.get("valor_unitario"))) is not None]
    if not amostras:
        return {"n": 0, "outliers": []}
    v = np.array([x for _, x in amostras], dtype=float)
    q1, mediana, q3 = np.percentile(v, [25, 50, 75], method="linear")
    iqr = q3 - q1
    li, ls = q1 - FATOR_IQR * iqr, q3 + FATOR_IQR * iqr
    outliers = [{"id": c.get("id"), "valor_unitario": x, "link": c.get("link"),
                 "tipo": "acima" if x > ls else "abaixo"}
                for c, x in amostras if x < li or x > ls]
    brutos = {"mediana": mediana, "media": v.mean(), "q1": q1, "q3": q3,
              "minimo": v.min(), "maximo": v.max(), "iqr": iqr,
              "limite_inferior": li, "limite_superior": ls}
    return {"n": len(amostras), **{k: round(float(x), 2) for k, x in brutos.items()},
            "metodo_quartil": METODO_QUARTIL, "outliers": outliers}


def avaliar(preco: Any, est: dict) -> dict:
    """Classifica o preço de referência contra as estatísticas já arredondadas.

    Regras do Requisito 11: com n < `MIN_AMOSTRAS`, status "dados insuficientes"
    e nível None, sem mediana, faixa, limites nem diferença. Senão: acima do
    limite superior, "acima"/"alerta_forte"; acima de Q3, "acima"/"revisar";
    abaixo do limite inferior, "abaixo"/"alerta_forte"; abaixo de Q1,
    "abaixo"/"revisar"; no resto (Q1 ≤ p ≤ Q3), "coerente"/"ok". A diferença
    para a mediana sai em % com 1 casa (None se a mediana não é maior que zero).
    Preço inválido devolve `{"erro": ...}`.
    """
    p = como_preco(preco)
    if p is None:
        return {"erro": "preço de referência inválido"}
    n = int(est.get("n") or 0)
    saida = {"preco_referencia": p, "n": n}
    if n < MIN_AMOSTRAS:
        return saida | {"status": "dados insuficientes", "nivel": None,
                        "mensagem": f"Só {n} amostra(s) similar(es); são necessárias pelo menos "
                                    f"{MIN_AMOSTRAS}. Não há dados suficientes para avaliar."}
    q1, q3 = est["q1"], est["q3"]
    li, ls = est["limite_inferior"], est["limite_superior"]
    med = est["mediana"]
    if p > ls:
        status, nivel = "acima", "alerta_forte"
    elif p > q3:
        status, nivel = "acima", "revisar"
    elif p < li:
        status, nivel = "abaixo", "alerta_forte"
    elif p < q1:
        status, nivel = "abaixo", "revisar"
    else:
        status, nivel = "coerente", "ok"
    return saida | {"status": status, "nivel": nivel, "mediana": med,
                    "faixa": [q1, q3], "limites_iqr": [li, ls],
                    "diferenca_mediana_pct": round((p - med) / med * 100, 1) if med > 0 else None,
                    "mensagem": MENSAGENS[(status, nivel)]}


# ---------------------------------------------------------------------------
# Ferramenta buscar_precos (Requisito 29; Requisito 28, critérios 7, 8 e 10)
# ---------------------------------------------------------------------------

def buscar_precos(descricao: Any, preco_referencia: Any = None, k: Any = K_MAX, *,
                  base: BaseNotebooks | None = None) -> dict:
    """Preços homologados de notebooks similares, com prioridade para SC.

    - Erro sem exceção (`{"ferramenta", "erro", "fontes": []}`) para descrição
      vazia, `k` que não vira inteiro, preço informado que não é número finito
      maior que zero e base ausente ou recusada (mensagem com
      `python limpar_notebooks.py`).
    - `k` vai para `min(max(k, 1), K_MAX)`.
    - Similares: linhas com score ≥ `LIMIAR_PRECOS`. Escopo "SC" se SC tem pelo
      menos `MIN_AMOSTRAS` similares, senão "nacional" (todas as UFs).
    - Candidatos: os `k` similares do escopo de maior score, em ordem não
      crescente e, no empate, na ordem da base, só com `CAMPOS_CANDIDATO_PRECOS`.
    - Estatísticas sobre os candidatos; avaliação só com preço de referência.
    - `fontes`: links dos candidatos, sem repetição, na ordem da primeira ocorrência.

    `base` permite injetar uma base sintética; sem ela, usa `obter_base_notebooks()`.
    A saída passa por `serializavel`.
    """
    def erro(msg: str) -> dict:
        return {"ferramenta": "buscar_precos", "erro": msg, "fontes": []}

    if not isinstance(descricao, str) or not descricao.strip():
        return erro("descrição vazia")
    try:
        k = min(max(int(k), 1), K_MAX)
    except (TypeError, ValueError, OverflowError):
        return erro("k deve ser um número inteiro")
    p = None
    if preco_referencia is not None:
        p = como_preco(preco_referencia)
        if p is None:
            return erro("preço de referência inválido")
    if base is None:   # `base or ...` trataria uma base vazia (len 0) como ausente
        try:
            base = obter_base_notebooks()
        except (OSError, ValueError) as e:   # FileNotFoundError é OSError
            return erro(str(e))

    consulta = normalizar_descricao(descricao)
    atributos = extrair_atributos(consulta)
    score = base.scores(consulta, atributos)
    similares = np.flatnonzero(score >= LIMIAR_PRECOS)
    sc = similares[base.uf[similares] == "SC"]
    escopo, pool = ("SC", sc) if len(sc) >= MIN_AMOSTRAS else ("nacional", similares)
    escolhidos = pool[np.argsort(-score[pool], kind="stable")][:k]   # empate: ordem da base
    candidatos = [base.candidato(i, score[i]) for i in escolhidos]
    est = calcular_estatisticas(candidatos)
    saida = {"ferramenta": "buscar_precos", "atributos_consulta": atributos,
             "escopo": escopo, "n_similares_sc": len(sc), "n_similares_total": len(similares),
             "n_candidatos": len(candidatos), "candidatos": candidatos, "estatisticas": est,
             "avaliacao": avaliar(p, est) if p is not None else None,
             "fontes": list(dict.fromkeys(c["link"] for c in candidatos if c["link"]))}
    if not candidatos:
        saida["aviso"] = MSG_SEM_SIMILARES
    return serializavel(saida)


# ---------------------------------------------------------------------------
# Ferramenta buscar_normas (Requisito 30)
# ---------------------------------------------------------------------------

MSG_SEM_NORMAS = "nada encontrado na base de normas"
CAMPOS_TRECHO_BASE = ("fonte", "referencia", "url", "texto")   # lidos de cada trecho da base


def ler_trechos_normas(caminho: Path | str = CAMINHO_BASE_NORMAS) -> list[dict]:
    """Trechos de `data/kb/base_normas.json`, só com leitura do arquivo.

    `FileNotFoundError` se o arquivo não existe. `ValueError` se não pode ser
    lido, não é um objeto JSON com a lista `trechos` ou algum trecho não tem
    fonte, referencia, url e texto como texto. Mensagens sem o caminho absoluto.
    """
    caminho = Path(caminho)
    rotulo = _rotulo(caminho)
    if not caminho.is_file():
        raise FileNotFoundError(f"não encontrei {rotulo}")
    try:
        dados = json.loads(caminho.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:   # JSONDecodeError e UnicodeDecodeError são ValueError
        raise ValueError(f"não consegui ler {rotulo} ({type(e).__name__})") from e
    if not isinstance(dados, dict) or not isinstance(dados.get("trechos"), list):
        raise ValueError(f"{rotulo} não é um objeto JSON com a lista trechos")
    for i, t in enumerate(dados["trechos"]):
        if not isinstance(t, dict) or not all(isinstance(t.get(c), str) for c in CAMPOS_TRECHO_BASE):
            raise ValueError(f"{rotulo}: o trecho {i} não tem fonte, referencia, url e texto")
    return dados["trechos"]


@lru_cache(maxsize=1)
def obter_indice_normas() -> tuple[ModuleType, Any]:
    """Par (módulo `normas_api`, `Indice` BM25 sobre a Base_Normas), montado uma vez por processo.

    O módulo vem de `gerar_normas.carregar_normas_api()`: a importação só define
    funções, sem download. A base é lida aqui, e não por `normas_api.carregar`,
    porque essa função reconstrói e regrava o JSON quando ele falta ou não tem a lei.
    Erros não ficam no cache: depois de rodar `python gerar_normas.py`, a
    chamada seguinte monta o índice.
    """
    try:
        na = gerar_normas.carregar_normas_api()
    except Exception as e:   # executa o script do usuário: qualquer falha vira ImportError
        raise ImportError(f"não consegui carregar data/normas_api.py ({type(e).__name__})") from e
    return na, na.Indice(ler_trechos_normas(CAMINHO_BASE_NORMAS))


def buscar_normas(pergunta: Any, k: Any = K_NORMAS_PADRAO, *,
                  indice: tuple[ModuleType, Any] | None = None) -> dict:
    """Trechos da Lei 14.133/2021 e da IN SEGES/ME 65/2021 relevantes para a pergunta.

    - Erro sem exceção (`{"ferramenta", "erro", "fontes": []}`) para pergunta
      vazia ou só com espaços, `k` que não vira inteiro e base ausente ou
      inválida (mensagem com `python gerar_normas.py`).
    - `k` vai para `min(max(k, 1), K_NORMAS_MAX)`.
    - O número do artigo citado na pergunta (expressão `ARTIGO` de
      `normas_api`, por exemplo "art. 23") vai para `Indice.buscar`, que põe à
      frente os trechos cuja referência começa com "art. N". `Indice.buscar`
      só devolve trechos com relevância BM25 maior que zero, em ordem de relevância.
    - Cada trecho sai só com fonte, referencia, url, texto (até
      `MAX_TEXTO_NORMA` caracteres) e relevancia; `fontes` tem as urls não
      vazias, sem repetição, na ordem da primeira ocorrência.
    - Sem trechos, a saída traz o aviso `MSG_SEM_NORMAS`.

    `indice` permite injetar o par (módulo, Indice) no formato de
    `obter_indice_normas()`; sem ele, usa o índice da Base_Normas.
    """
    def erro(msg: str) -> dict:
        return {"ferramenta": "buscar_normas", "erro": msg, "fontes": []}

    if not isinstance(pergunta, str) or not pergunta.strip():
        return erro("pergunta vazia")
    try:
        k = min(max(int(k), 1), K_NORMAS_MAX)
    except (TypeError, ValueError, OverflowError):
        return erro("k deve ser um número inteiro")
    if indice is None:
        try:
            indice = obter_indice_normas()
        except (OSError, ValueError, KeyError, TypeError, ImportError) as e:   # FileNotFoundError é OSError
            return erro(f"base de normas ausente ou inválida ({e}); rode {COMANDO_NORMAS}")
    na, ind = indice

    m = na.ARTIGO.search(pergunta)
    achados = ind.buscar(pergunta, k, m.group(1) if m else None)[:k]
    trechos = [{"fonte": t["fonte"], "referencia": t["referencia"], "url": t["url"],
                "texto": t["texto"][:MAX_TEXTO_NORMA], "relevancia": t["relevancia"]}
               for t in achados]
    saida = {"ferramenta": "buscar_normas", "n_trechos": len(trechos), "trechos": trechos,
             "fontes": list(dict.fromkeys(t["url"] for t in trechos if t["url"]))}
    if not trechos:
        saida["aviso"] = MSG_SEM_NORMAS
    return saida
