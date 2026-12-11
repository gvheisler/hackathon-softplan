"""Carregamento e normalização da base de preços do Revisa Preço.

Este módulo não depende de Streamlit nem do LLM. As funções de normalização
são usadas pelo filtro de categoria do `baixar_dados.py`, pelo carregamento do
CSV e pela busca de similares em `ferramentas.py`.
"""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path

import pandas as pd

CAMINHO_CSV = Path(__file__).parent / "data" / "itens_homologados.csv"
CAMINHO_META = Path(__file__).parent / "data" / "metadados.json"

# ---------------------------------------------------------------------------
# Normalização de descrição (Requisito 8, critérios 2, 3, 4 e 7)
# ---------------------------------------------------------------------------

# (regex do sufixo depois de um número, forma canônica). A alternância é
# tentada em ordem, com retrocesso: "gigabytes" falha em "gigas?" pelo \b e
# casa em "gigabytes?".
_SUFIXOS = [
    (r"gb|gigas?|gigabytes?", "gb"),
    (r"tb|teras?|terabytes?", "tb"),
    (r"mb|megabytes?", "mb"),
    (r"ghz", "ghz"),
    (r"mhz", "mhz"),
    (r"pol|polegadas?", "pol"),
    (r"watts?|w", "w"),
    (r"va", "va"),
    (r"hz", "hz"),
]

# Número inteiro ou decimal (ponto) seguido, com ou sem espaço, de um sufixo
# que forma palavra inteira. "1 gbps" não casa, porque "gb" não fecha palavra.
_NUM_SUFIXO = re.compile(
    r"([0-9]+(?:\.[0-9]+)?) *(" + "|".join(p for p, _ in _SUFIXOS) + r")\b"
)

_CANONICO = [(re.compile(padrao), canon) for padrao, canon in _SUFIXOS]

# Aspas de polegada logo após um número: ", '', “ e ”.
_ASPAS_POLEGADA = re.compile(r"([0-9])\s*(\"|''|\u201c|\u201d)")
_VIRGULA_DECIMAL = re.compile(r"(?<=[0-9]),(?=[0-9])")
_FORA_DO_ALFABETO = re.compile(r"[^a-z0-9. ]")
_PONTO_FORA_DE_NUMERO = re.compile(r"(?<![0-9])\.|\.(?![0-9])")
_ESPACOS = re.compile(r" +")


def _canonico(sufixo: str) -> str:
    return next(canon for padrao, canon in _CANONICO if padrao.fullmatch(sufixo))


def _como_texto(valor: object) -> str:
    """Converte a entrada em texto; None, NaN, pd.NA e NaT viram ""."""
    if valor is None:
        return ""
    if isinstance(valor, str):
        return valor
    try:
        if valor != valor:  # NaN e NaT são diferentes de si mesmos
            return ""
    except TypeError:  # pd.NA não tem valor lógico definido
        return ""
    return str(valor)


def normalizar_descricao(texto: str | None) -> str:
    """Normaliza uma descrição para comparação.

    Minúsculas, sem acentos, vírgula entre dígitos vira ponto, só caracteres de
    `[a-z0-9. ]`, ponto só entre dígitos, número + unidade de medida em um único
    token ("8 GB" -> "8gb", '15,6"' -> "15.6pol") e espaços colapsados, sem
    espaços nas pontas. A função é idempotente. Entrada nula, vazia ou só com
    caracteres removidos produz "".
    """
    s = _como_texto(texto)
    if not s:
        return ""
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = _ASPAS_POLEGADA.sub(r"\1 pol ", s)  # 15,6" -> 15,6 pol
    s = _VIRGULA_DECIMAL.sub(".", s)  # 21,5 -> 21.5
    s = _FORA_DO_ALFABETO.sub(" ", s)  # pontuação, símbolos e outros espaços
    s = _PONTO_FORA_DE_NUMERO.sub(" ", s)  # ponto só entre dígitos
    s = _NUM_SUFIXO.sub(lambda m: m.group(1) + _canonico(m.group(2)), s)  # 8 gb -> 8gb
    return _ESPACOS.sub(" ", s).strip()


# ---------------------------------------------------------------------------
# Normalização de unidade (Requisito 8, critérios 3, 5, 7 e 8)
# ---------------------------------------------------------------------------

_UNIDADES = {
    "un": {"un", "und", "unid", "unidade", "unidades", "u", "pc", "peca", "pecas", "unitario"},
    "cx": {"cx", "caixa", "caixas"},
    "pct": {"pct", "pacote", "pacotes"},
    "kit": {"kit", "kits"},
    "conj": {"conj", "conjunto", "conjuntos"},
    "par": {"par", "pares"},
    "m": {"m", "metro", "metros"},
    "m2": {"m2", "metro quadrado"},
    "rolo": {"rolo", "rolos", "rl"},
}
_ALIAS = {alias: canon for canon, aliases in _UNIDADES.items() for alias in aliases}


def normalizar_unidade(unidade: str | None) -> str:
    """Normaliza a unidade com as regras da descrição e mapeia aliases conhecidos.

    "UN", "Unidade", "UND", "UNID." e "peça" produzem "un". Unidade desconhecida
    fica com o próprio texto normalizado ("Resma" -> "resma"). Idempotente.
    """
    s = normalizar_descricao(unidade)
    return _ALIAS.get(s, s)


# ---------------------------------------------------------------------------
# Carregamento (Requisito 8, critérios 1, 6 e 7; Requisito 22, critério 5)
# ---------------------------------------------------------------------------

# Colunas numéricas do CSV. As demais (id, id_compra, codigo_catalogo, catalogo,
# ncm, descricao, unidade, link etc.) ficam como texto, com vazio igual a "".
_COLUNAS_FLOAT = ("quantidade", "valor_unitario_estimado", "valor_unitario_homologado")
_COLUNA_INT = "numero_item"


def carregar_dados(caminho: Path = CAMINHO_CSV) -> pd.DataFrame:
    """Lê o CSV de itens homologados e acrescenta as colunas normalizadas.

    Todas as colunas são lidas como texto, sem conversão de "NA", "null" etc.
    para nulo, o que preserva zeros à esquerda em ids e códigos. Depois,
    `quantidade` e os valores viram float e `numero_item` vira Int64; texto não
    numérico vira NaN. Linhas com `valor_unitario_homologado` vazio, não
    numérico ou <= 0 são descartadas e o índice é refeito (0..n-1).
    `descricao_norm` e `unidade_norm` existem só em memória; o arquivo não é
    regravado.
    """
    df = pd.read_csv(caminho, dtype=str, na_filter=False, encoding="utf-8-sig")

    for coluna in _COLUNAS_FLOAT:
        if coluna in df.columns:
            df[coluna] = pd.to_numeric(df[coluna], errors="coerce").astype("float64")
    if _COLUNA_INT in df.columns:
        item = pd.to_numeric(df[_COLUNA_INT], errors="coerce")
        df[_COLUNA_INT] = item.where(item % 1 == 0).astype("Int64")

    df = df[df["valor_unitario_homologado"] > 0].reset_index(drop=True)  # NaN > 0 é False
    df["descricao_norm"] = df["descricao"].map(normalizar_descricao).astype(str)
    df["unidade_norm"] = df["unidade"].map(normalizar_unidade).astype(str)
    return df


def carregar_metadados(caminho: Path = CAMINHO_META) -> dict:
    """Lê `metadados.json`; devolve {} se o arquivo não existe, não pode ser
    lido, não é JSON válido ou não contém um objeto JSON."""
    try:
        with open(caminho, encoding="utf-8") as arquivo:
            meta = json.load(arquivo)
    except (OSError, ValueError):  # JSONDecodeError e UnicodeDecodeError são ValueError
        return {}
    return meta if isinstance(meta, dict) else {}
