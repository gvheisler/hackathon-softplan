"""Gera `data/notebooks_limpo.csv`, cópia de `data/notebooks_pncp.csv` sem dados de fornecedor.

Remove só as colunas `fornecedor` e `cnpj_fornecedor` e mantém as linhas, a ordem e os
demais valores (todas as colunas são lidas como texto). Antes de gravar, confere:
(a) nenhum nome de coluna contém fornecedor, cpf, ni_ ou razao_social; (b) nenhum texto
está no formato de CPF com máscara; (c) a cópia tem o mesmo número de linhas do original.
A cópia é gravada em um arquivo temporário e só então substitui o destino (`os.replace`).
O original nunca é alterado: o hash SHA-256 dele é conferido antes de substituir o destino.

Uso, em `revisa-preco/`:

    python limpar_notebooks.py
"""

from __future__ import annotations

import hashlib
import os
import re
import sys
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parent
ORIGEM = RAIZ / "data" / "notebooks_pncp.csv"
DESTINO = RAIZ / "data" / "notebooks_limpo.csv"
COLUNAS_REMOVIDAS = ("fornecedor", "cnpj_fornecedor")
TRECHOS_PROIBIDOS = ("fornecedor", "cpf", "ni_", "razao_social")
CPF = re.compile(r"\d{3}\.\d{3}\.\d{3}-\d{2}")
MAX_IDS_NA_MENSAGEM = 20      # ids de linha listados por coluna na mensagem de erro (b)


def ler(caminho: Path) -> pd.DataFrame:
    """Lê o CSV com todas as colunas como texto, sem converter vazios em NaN.

    `utf-8-sig` descarta o BOM do início do arquivo, se houver, para que a primeira
    coluna se chame `id` e não `\\ufeffid`.
    """
    return pd.read_csv(caminho, dtype=str, na_filter=False, encoding="utf-8-sig")


def limpar(df: pd.DataFrame) -> pd.DataFrame:
    """Remove as colunas de COLUNAS_REMOVIDAS presentes; linhas, ordem e valores ficam iguais."""
    presentes = [c for c in COLUNAS_REMOVIDAS if c in df.columns]
    return df.drop(columns=presentes)


def _ids_linhas(copia: pd.DataFrame, mascara: pd.Series) -> list[str]:
    """Ids das linhas marcadas: coluna `id` quando existe, senão o rótulo do índice."""
    marcadas = mascara.to_numpy(dtype=bool)
    ids = copia["id"].to_numpy()[marcadas] if "id" in copia.columns else copia.index[marcadas]
    return [str(v) for v in ids]


def _tem_cpf(valor: object) -> bool:
    return isinstance(valor, str) and CPF.search(valor) is not None


def verificar_copia_limpa(copia: pd.DataFrame, n_original: int) -> list[str]:
    """Faz as conferências (a), (b) e (c) e devolve o relatório, uma linha por conferência.

    Se alguma conferência falha, levanta ValueError com a conferência e o nome da coluna
    ou os ids das linhas. A mensagem nunca traz o valor encontrado na célula.
    """
    falhas: list[str] = []

    proibidas = [str(c) for c in copia.columns
                 if any(t in str(c).lower() for t in TRECHOS_PROIBIDOS)]
    if proibidas:
        falhas.append("(a) coluna com nome proibido: " + ", ".join(proibidas))

    for coluna in copia.columns:
        mascara = copia[coluna].map(_tem_cpf)
        if not mascara.any():
            continue
        ids = _ids_linhas(copia, mascara)
        mostrados = ", ".join(ids[:MAX_IDS_NA_MENSAGEM])
        resto = (f" e mais {len(ids) - MAX_IDS_NA_MENSAGEM}"
                 if len(ids) > MAX_IDS_NA_MENSAGEM else "")
        falhas.append(f"(b) texto no formato de CPF na coluna {str(coluna)!r}, "
                      f"{len(ids)} linha(s), id: {mostrados}{resto}")

    if len(copia) != n_original:
        falhas.append(f"(c) a cópia tem {len(copia)} linhas e o original tem {n_original}")

    if falhas:
        raise ValueError("conferência da cópia limpa falhou: " + "; ".join(falhas))

    return [
        f"(a) nenhum nome de coluna contém {', '.join(TRECHOS_PROIBIDOS)}: ok "
        f"({len(copia.columns)} colunas)",
        "(b) nenhum texto no formato de CPF com máscara: ok",
        f"(c) mesmo número de linhas do original: ok ({n_original})",
    ]


def sha256(caminho: Path) -> str:
    """Hash SHA-256 do arquivo, lido em blocos de 1 MiB."""
    h = hashlib.sha256()
    with open(caminho, "rb") as f:
        for bloco in iter(lambda: f.read(1 << 20), b""):
            h.update(bloco)
    return h.hexdigest()


def _exibir(caminho: Path) -> str:
    try:
        return caminho.resolve().relative_to(RAIZ).as_posix()
    except ValueError:
        return str(caminho)


def main(origem: Path = ORIGEM, destino: Path = DESTINO) -> int:
    """Gera a cópia limpa. Devolve 0 em sucesso; 1 com mensagem no stderr em qualquer falha.

    Em falha, o destino não é criado nem alterado e o arquivo temporário é apagado.
    """
    origem, destino = Path(origem), Path(destino)
    tmp = destino.with_name(destino.name + ".tmp")
    try:
        if origem.resolve() == destino.resolve():
            raise ValueError("o destino não pode ser o próprio arquivo original")
        hash_antes = sha256(origem)
        original = ler(origem)
        removidas = [c for c in COLUNAS_REMOVIDAS if c in original.columns]
        copia = limpar(original)
        relatorio = verificar_copia_limpa(copia, len(original))

        validas = copia["status"].str.strip() == "valido"
        n_validas = int(validas.sum())
        n_validas_sc = int((validas & (copia["uf"].str.strip().str.upper() == "SC")).sum())

        copia.to_csv(tmp, index=False, encoding="utf-8", lineterminator="\n")
        hash_depois = sha256(origem)
        if hash_depois != hash_antes:
            raise RuntimeError(f"o hash SHA-256 de {_exibir(origem)} mudou durante a execução")
        os.replace(tmp, destino)
    except Exception as e:  # noqa: BLE001 - qualquer falha encerra com código 1
        print(f"Erro ({type(e).__name__}): {e}", file=sys.stderr)
        return 1
    finally:
        tmp.unlink(missing_ok=True)

    print(f"Cópia limpa gravada em {_exibir(destino)}")
    print(f"Colunas removidas: {', '.join(removidas) if removidas else 'nenhuma'}")
    print(f"Linhas: {len(copia)}")
    print(f'Linhas "valido": {n_validas}')
    print(f'Linhas "valido" de SC: {n_validas_sc}')
    print("Conferências:")
    for linha in relatorio:
        print(f"  {linha}")
    print(f"  hash SHA-256 de {_exibir(origem)} inalterado: ok ({hash_depois})")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")   # console do Windows
        sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main())
