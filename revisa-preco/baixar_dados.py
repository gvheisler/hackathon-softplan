"""Download do recorte do PNCP (informática, UF = SC, últimos 12 meses, itens homologados).

Este módulo contém o cliente HTTP do PNCP (`ClientePNCP`): intervalo mínimo entre
requisições, backoff exponencial com jitter e `Retry-After`, cache em disco e as
listagens paginadas de contratações (E1), itens (E2) e resultados (E3).
Os filtros de categoria, a extração das linhas e o `main` são acrescentados nas
tarefas seguintes do plano.
"""

from __future__ import annotations

import hashlib
import json
import logging
import math
import os
import random
import time
from collections.abc import Iterator
from datetime import date
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlencode

import requests

log = logging.getLogger("baixar_dados")

# ---------------------------------------------------------------------------
# Configuração do cliente HTTP
# ---------------------------------------------------------------------------

BASE_CONSULTA = "https://pncp.gov.br/api/consulta"   # API de Consultas (E1)
BASE_PNCP = "https://pncp.gov.br/api/pncp"           # API PNCP (E2 e E3)

PASTA_PROJETO = Path(__file__).resolve().parent
CACHE_DIR = PASTA_PROJETO / "data" / "_cache"

USER_AGENT = "revisa-preco-hackathon/0.1"
TIMEOUT = (10, 60)                                   # (conexão, leitura) em segundos
RETRY_STATUS = frozenset({429, 500, 502, 503, 504})
INTERVALO_PADRAO = 0.25                              # no máximo 4 requisições por segundo
MAX_TENTATIVAS = 5
# Relógio monotônico do intervalo mínimo. No Windows com Python ≤ 3.12, time.monotonic
# tem resolução de 15,6 ms e o intervalo ficaria até um tique abaixo do mínimo; nesse
# caso usa time.perf_counter, que também é monotônico e tem resolução de microssegundos.
RELOGIO = (time.monotonic if time.get_clock_info("monotonic").resolution <= 1e-3
           else time.perf_counter)
BACKOFF_BASE = 2.0
BACKOFF_TETO = 60.0
JITTER = (0.8, 1.2)
TAMANHO_PAGINA = 50                                  # máximo aceito pela API de Consultas (E1)

# Erros de rede que levam a nova tentativa. Timeout cobre conexão (10 s) e leitura (60 s);
# ChunkedEncodingError é a conexão caindo no meio do corpo da resposta.
ERROS_REDE = (
    requests.Timeout,
    requests.ConnectionError,
    requests.exceptions.ChunkedEncodingError,
)


class FalhaPNCP(Exception):
    """As tentativas de uma requisição se esgotaram sem resposta válida.

    `url` é a URL pedida e `params` os parâmetros da consulta. A mensagem traz a
    URL completa (com a query), para o log apontar a janela ou a página afetada.
    """

    def __init__(self, url: str, params: dict | None = None) -> None:
        self.url = url
        self.params = dict(params or {})
        super().__init__(_url_completa(url, self.params))


def _params_ordenados(params: dict | None) -> list[tuple[str, Any]]:
    """Parâmetros em ordem de nome, sem os valores None (que o requests também omite)."""
    if not params:
        return []
    return sorted(((str(k), v) for k, v in params.items() if v is not None),
                  key=lambda kv: kv[0])


def _url_completa(url: str, params: dict | None) -> str:
    query = urlencode(_params_ordenados(params), doseq=True)
    return f"{url}?{query}" if query else url


def chave_cache(url: str, params: dict | None = None) -> str:
    """sha1 da URL com os parâmetros ordenados por nome: a ordem do dict não muda a chave."""
    return hashlib.sha1(_url_completa(url, params).encode("utf-8")).hexdigest()


def _inteiro(valor: Any, padrao: int) -> int:
    """Inteiro de um campo de paginação da API; ausente ou não numérico vale `padrao`."""
    if valor is None or isinstance(valor, bool):
        return padrao
    try:
        return int(valor)
    except (TypeError, ValueError):
        return padrao


def _retry_after_segundos(retry_after: Any) -> float:
    """Valor numérico (finito e não negativo) do Retry-After; qualquer outro valor vale 0."""
    if retry_after is None or isinstance(retry_after, bool):
        return 0.0
    try:
        valor = float(str(retry_after).strip())
    except ValueError:                   # ex.: Retry-After em formato de data HTTP
        return 0.0
    if not math.isfinite(valor) or valor < 0:
        return 0.0
    return valor


def calcular_espera(tentativa: int, retry_after: str | float | None,
                    base: float = BACKOFF_BASE, teto: float = BACKOFF_TETO,
                    rng: random.Random | None = None) -> float:
    """Espera, em segundos, antes da próxima tentativa.

    `tentativa` é o índice, a partir de 0, da tentativa que falhou (n − 1 no
    Requisito 4.2). A espera de backoff é min(teto, base·2^tentativa) vezes um
    jitter entre 0,8 e 1,2: 2, 4, 8, 16, 32 s de base e nunca mais de 72 s.
    Um Retry-After numérico funciona como piso; ausente ou não numérico é ignorado.
    """
    rng = rng or random.Random()
    expoente = min(max(int(tentativa), 0), 64)       # evita estouro com tentativas absurdas
    exponencial = min(teto, base * (2 ** expoente)) * rng.uniform(*JITTER)
    return max(_retry_after_segundos(retry_after), exponencial)


class ClientePNCP:
    """Cliente HTTP das APIs do PNCP com limite de taxa, backoff e cache em disco.

    `sessao`, `rng`, `espera` (função de dormir) e `relogio` (função monotônica)
    podem ser injetados para testes rápidos e determinísticos.
    """

    def __init__(self, intervalo_min: float = INTERVALO_PADRAO,
                 max_tentativas: int = MAX_TENTATIVAS,
                 cache_dir: Path | str | None = CACHE_DIR,
                 sessao: Any | None = None, *,
                 rng: random.Random | None = None,
                 espera: Callable[[float], Any] = time.sleep,
                 relogio: Callable[[], float] = RELOGIO) -> None:
        if intervalo_min < 0:
            raise ValueError("intervalo_min deve ser maior ou igual a 0")
        if max_tentativas < 1:
            raise ValueError("max_tentativas deve ser maior ou igual a 1")
        self.intervalo_min = float(intervalo_min)
        self.max_tentativas = int(max_tentativas)
        self.cache_dir = Path(cache_dir) if cache_dir is not None else None
        self.sessao = sessao if sessao is not None else requests.Session()
        self.rng = rng or random.Random()
        self.espera = espera
        self.relogio = relogio
        self.n_requisicoes = 0           # só requisições de rede, inclusive novas tentativas
        self._ultimo_inicio: float | None = None

    # -- cache ---------------------------------------------------------------

    def _arquivo_cache(self, url: str, params: dict | None) -> Path | None:
        if self.cache_dir is None:
            return None
        return self.cache_dir / f"{chave_cache(url, params)}.json"

    @staticmethod
    def _ler_cache(arquivo: Path) -> tuple[bool, Any]:
        """(achou, conteúdo). Arquivo corrompido conta como ausente e é baixado de novo."""
        try:
            return True, json.loads(arquivo.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return False, None
        except (OSError, ValueError) as erro:
            log.warning("Cache ilegível em %s (%s): refazendo a requisição", arquivo, erro)
            return False, None

    @staticmethod
    def _gravar_cache(arquivo: Path, dados: Any) -> None:
        """Grava em arquivo temporário e troca no fim, para não deixar cache pela metade."""
        arquivo.parent.mkdir(parents=True, exist_ok=True)
        temporario = arquivo.with_name(f"{arquivo.name}.{os.getpid()}.tmp")
        temporario.write_text(json.dumps(dados, ensure_ascii=False), encoding="utf-8")
        os.replace(temporario, arquivo)

    # -- rede ----------------------------------------------------------------

    def _aguardar_vez(self) -> None:
        """Garante intervalo_min entre os inícios de duas requisições de rede."""
        if self._ultimo_inicio is not None and self.intervalo_min > 0:
            falta = self.intervalo_min - (self.relogio() - self._ultimo_inicio)
            if falta > 0:
                self.espera(falta)
        self._ultimo_inicio = self.relogio()

    def _esperar_backoff(self, tentativa: int, retry_after: Any, motivo: str,
                         url_log: str) -> None:
        """Dorme o backoff, exceto depois da última tentativa (que vira FalhaPNCP)."""
        if tentativa + 1 >= self.max_tentativas:
            log.warning("%s em %s (tentativa %d/%d): tentativas esgotadas",
                        motivo, url_log, tentativa + 1, self.max_tentativas)
            return
        segundos = calcular_espera(tentativa, retry_after, rng=self.rng)
        log.info("%s em %s (tentativa %d/%d): nova tentativa em %.1f s",
                 motivo, url_log, tentativa + 1, self.max_tentativas, segundos)
        self.espera(segundos)

    def get_json(self, url: str, params: dict | None = None) -> Any | None:
        """JSON de uma resposta 200; None para 204 ou para HTTP não repetível (ex.: 404).

        Levanta FalhaPNCP depois de `max_tentativas` requisições que terminaram em
        429/500/502/503/504, timeout ou erro de conexão. Só 200 e 204 vão para o cache.
        """
        arquivo = self._arquivo_cache(url, params)
        if arquivo is not None:
            achou, dados = self._ler_cache(arquivo)
            if achou:
                return dados

        url_log = _url_completa(url, params)
        for tentativa in range(self.max_tentativas):
            self._aguardar_vez()
            self.n_requisicoes += 1
            try:
                resposta = self.sessao.get(url, params=params, timeout=TIMEOUT,
                                           headers={"User-Agent": USER_AGENT})
            except ERROS_REDE as erro:
                self._esperar_backoff(tentativa, None, type(erro).__name__, url_log)
                continue

            status = resposta.status_code
            if status == 204:
                dados = None
            elif status == 200:
                try:
                    dados = resposta.json()
                except ValueError:       # corpo truncado ou não JSON: trata como instabilidade
                    self._esperar_backoff(tentativa, None, "HTTP 200 sem JSON válido", url_log)
                    continue
            elif status in RETRY_STATUS:
                self._esperar_backoff(tentativa, resposta.headers.get("Retry-After"),
                                      f"HTTP {status}", url_log)
                continue
            else:
                log.warning("HTTP %s em %s: registro ignorado", status, url_log)
                return None

            if arquivo is not None:
                self._gravar_cache(arquivo, dados)
            return dados

        raise FalhaPNCP(url, params)

    # -- listagens -----------------------------------------------------------

    def listar_contratacoes(self, inicio: date, fim: date, modalidade: int,
                            uf: str) -> Iterator[dict]:
        """Compras publicadas entre `inicio` e `fim` (E1), página a página, em ordem.

        Pede `pagina` = 1, 2, ... com `tamanhoPagina` = 50 e entrega cada registro
        uma vez. Para em HTTP 204 ou 4xx (get_json devolve None), em `data` vazio ou
        ausente, em `paginasRestantes` ≤ 0 ou ausente, ou quando `pagina` ≥
        `totalPaginas` (ausente vale a página corrente). FalhaPNCP é propagada sem
        pedir as páginas seguintes.
        """
        url = f"{BASE_CONSULTA}/v1/contratacoes/publicacao"
        pagina = 1
        while True:
            dados = self.get_json(url, {
                "dataInicial": inicio.strftime("%Y%m%d"),
                "dataFinal": fim.strftime("%Y%m%d"),
                "codigoModalidadeContratacao": int(modalidade),
                "uf": uf,
                "pagina": pagina,
                "tamanhoPagina": TAMANHO_PAGINA,
            })
            if not isinstance(dados, dict):
                if dados is not None:
                    log.warning("Resposta inesperada (%s) na página %d de %s: listagem encerrada",
                                type(dados).__name__, pagina, url)
                return
            registros = dados.get("data")
            if not isinstance(registros, list) or not registros:
                return
            yield from registros
            total = _inteiro(dados.get("totalPaginas"), pagina)
            restantes = _inteiro(dados.get("paginasRestantes"), 0)
            if restantes <= 0 or pagina >= total:
                return
            pagina += 1

    def listar_itens(self, cnpj: str, ano: int, sequencial: int) -> list[dict]:
        """Itens de uma compra (E2), em páginas de 50, na ordem devolvida pela API.

        Pede a página seguinte só quando a corrente vem com exatamente 50 itens.
        HTTP 204 ou 4xx (None) conta como página vazia e encerra com os itens já
        recebidos. FalhaPNCP é propagada e a lista parcial é descartada.
        """
        url = f"{BASE_PNCP}/v1/orgaos/{cnpj}/compras/{int(ano)}/{int(sequencial)}/itens"
        itens: list[dict] = []
        pagina = 1
        while True:
            lote = self.get_json(url, {"pagina": pagina, "tamanhoPagina": TAMANHO_PAGINA})
            if lote is None:
                lote = []
            elif not isinstance(lote, list):
                log.warning("Resposta inesperada (%s) na página %d de %s: listagem encerrada",
                            type(lote).__name__, pagina, url)
                lote = []
            itens.extend(lote)
            if len(lote) != TAMANHO_PAGINA:
                return itens
            pagina += 1

    def listar_resultados(self, cnpj: str, ano: int, sequencial: int,
                          numero_item: int) -> list[dict]:
        """Resultados de um item (E3), sem paginação; 204 ou 4xx viram lista vazia.

        FalhaPNCP é propagada.
        """
        url = (f"{BASE_PNCP}/v1/orgaos/{cnpj}/compras/{int(ano)}/{int(sequencial)}"
               f"/itens/{int(numero_item)}/resultados")
        dados = self.get_json(url)
        if dados is None:
            return []
        if not isinstance(dados, list):
            log.warning("Resposta inesperada (%s) em %s: sem resultados",
                        type(dados).__name__, url)
            return []
        return dados
