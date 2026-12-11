"""Configuração compartilhada dos testes do Revisa Preço.

- Põe a pasta `revisa-preco/` no `sys.path`, para importar `dados`, `baixar_dados`
  etc. sem instalar o projeto.
- Registra e carrega o perfil "revisa-preco" do Hypothesis
  (`max_examples=100`, `deadline=None`).
- Sessão HTTP falsa (`SessaoFalsa`, `RespostaFalsa`) e relógio falso
  (`RelogioFalso`) para testar o `ClientePNCP` sem rede e sem esperas reais.
- Base sintética de notebooks no formato de `data/notebooks_limpo.csv`
  (`notebooks_sinteticos`, `gravar_notebooks_sinteticos` e as fixtures
  `notebooks_sinteticos_df`, `csv_notebooks_sinteticos` e
  `base_notebooks_sintetica`), para testar `busca.py` sem a base real.
- Cliente Anthropic falso (`ClienteLLMFalso`, com `bloco_texto`,
  `bloco_ferramenta`, `resposta_llm` e `erro_sdk`), para testar
  `agente.responder` sem rede e sem chave.

As demais fixtures (base sintética de preços da fase 2) são acrescentadas nas
tarefas que as usam.
"""

import copy
import itertools
import json
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Callable

import pandas as pd
import pytest
import requests
from hypothesis import settings
from requests.structures import CaseInsensitiveDict

RAIZ_PROJETO = Path(__file__).resolve().parent.parent

if str(RAIZ_PROJETO) not in sys.path:
    sys.path.insert(0, str(RAIZ_PROJETO))

settings.register_profile("revisa-preco", max_examples=100, deadline=None)
settings.load_profile("revisa-preco")


# ---------------------------------------------------------------------------
# Sessão HTTP falsa para o ClientePNCP
# ---------------------------------------------------------------------------

class RespostaFalsa:
    """Resposta HTTP mínima com a interface que o ClientePNCP usa."""

    _SEM_CORPO = object()

    def __init__(self, status_code: int = 200, corpo: Any = _SEM_CORPO,
                 headers: dict | None = None) -> None:
        self.status_code = status_code
        self._corpo = corpo
        self.headers = CaseInsensitiveDict(headers or {})

    def json(self) -> Any:
        if self._corpo is RespostaFalsa._SEM_CORPO:
            raise requests.exceptions.JSONDecodeError("sem corpo JSON", "", 0)
        return copy.deepcopy(self._corpo)

    # Atalhos para montar roteiros
    @classmethod
    def ok(cls, corpo: Any) -> "RespostaFalsa":
        """HTTP 200 com corpo JSON."""
        return cls(200, corpo)

    @classmethod
    def sem_conteudo(cls) -> "RespostaFalsa":
        """HTTP 204 (página vazia no PNCP)."""
        return cls(204)

    @classmethod
    def erro(cls, status: int, retry_after: str | int | float | None = None) -> "RespostaFalsa":
        """HTTP de erro (4xx, 429 ou 5xx), com Retry-After opcional (numérico ou data)."""
        headers = {} if retry_after is None else {"Retry-After": str(retry_after)}
        return cls(status, headers=headers)

    def __repr__(self) -> str:
        return f"RespostaFalsa({self.status_code})"


def timeout_falso() -> requests.Timeout:
    """Timeout de leitura, como o requests levanta após 60 s sem resposta."""
    return requests.ReadTimeout("timeout falso")


def erro_conexao_falso() -> requests.ConnectionError:
    """Erro de conexão (DNS, recusa, queda de rede)."""
    return requests.ConnectionError("erro de conexão falso")


@dataclass
class ChamadaHTTP:
    """Registro de uma chamada feita à SessaoFalsa."""
    url: str
    params: dict | None
    timeout: Any
    headers: dict
    instante: float
    resultado: Any = field(repr=False, default=None)


class SessaoFalsa:
    """Sessão HTTP com respostas roteirizadas que registra cada chamada em `chamadas`.

    `roteiro` pode ser:
    - uma sequência de passos, consumidos em ordem, um por chamada; ou
    - uma função `roteiro(url, params, n)` que devolve o passo da n-ésima chamada
      (n começa em 0), útil para responder conforme a página pedida.

    Cada passo é uma `RespostaFalsa` (devolvida) ou uma exceção, instância ou
    classe (levantada), como `timeout_falso()` ou `requests.ConnectionError`.
    Chamar além do fim de um roteiro em lista falha com AssertionError.
    `relogio` define o instante registrado em cada chamada. O padrão é
    time.perf_counter (monotônico; time.monotonic tem resolução de 15,6 ms no
    Windows com Python ≤ 3.12, grosseira demais para medir intervalos de 0,25 s).
    """

    def __init__(self, roteiro: Any = (), relogio: Callable[[], float] = time.perf_counter) -> None:
        self._funcao = roteiro if callable(roteiro) else None
        self._passos = [] if callable(roteiro) else list(roteiro)
        self.relogio = relogio
        self.chamadas: list[ChamadaHTTP] = []

    def get(self, url: str, params: dict | None = None, timeout: Any = None,
            headers: dict | None = None, **_: Any) -> RespostaFalsa:
        n = len(self.chamadas)
        chamada = ChamadaHTTP(url=url, params=copy.deepcopy(params), timeout=timeout,
                              headers=dict(headers or {}), instante=self.relogio())
        self.chamadas.append(chamada)
        if self._funcao is not None:
            passo = self._funcao(url, params, n)
        else:
            if n >= len(self._passos):
                raise AssertionError(
                    f"SessaoFalsa: chamada {n + 1} além do roteiro de {len(self._passos)} passos")
            passo = self._passos[n]
        chamada.resultado = passo
        if isinstance(passo, BaseException) or (
                isinstance(passo, type) and issubclass(passo, BaseException)):
            raise passo
        return passo

    @property
    def n_chamadas(self) -> int:
        return len(self.chamadas)


class RelogioFalso:
    """Relógio monotônico falso: `dormir(s)` avança `agora()` sem esperar de verdade.

    Uso: `ClientePNCP(espera=relogio.dormir, relogio=relogio.agora)` e
    `SessaoFalsa(roteiro, relogio=relogio.agora)`; `esperas` guarda cada pedido de espera.
    """

    def __init__(self, inicio: float = 1000.0) -> None:
        self._agora = float(inicio)
        self.esperas: list[float] = []

    def agora(self) -> float:
        return self._agora

    def dormir(self, segundos: float) -> None:
        self.esperas.append(segundos)
        self._agora += max(0.0, segundos)


@pytest.fixture
def relogio_falso() -> RelogioFalso:
    return RelogioFalso()


@pytest.fixture
def sessao_falsa() -> type[SessaoFalsa]:
    """A classe SessaoFalsa, para montar a sessão com o roteiro de cada teste."""
    return SessaoFalsa


# ---------------------------------------------------------------------------
# Base sintética de notebooks (formato de data/notebooks_limpo.csv)
# ---------------------------------------------------------------------------

# Colunas da cópia limpa: as da base fornecida, sem fornecedor e cnpj_fornecedor.
COLUNAS_NOTEBOOKS_LIMPO = (
    "id", "orgao", "unidade", "uf", "municipio", "data_publicacao", "data_resultado",
    "numero_item", "descricao", "info_complementar", "cpu", "geracao", "ram_gb", "ssd_gb",
    "tela_pol", "unidade_medida", "quantidade", "valor_estimado", "valor_unitario", "link",
    "api_resultado", "status", "motivo_descarte", "outlier_iqr",
)


def _nb(seq: int, uf: str, municipio: str, data: str, descricao: str, valor: str,
        cpu: str = "", geracao: str = "", ram: str = "", ssd: str = "", tela: str = "",
        status: str = "valido", motivo: str = "", link: str | None = None,
        fica: bool = True) -> dict:
    """Uma linha sintética. `fica` diz se a linha deve entrar na Base_Notebooks."""
    cnpj = f"{83102434000100 + seq:014d}"
    ano = data[:4] if data[:4].isdigit() and "2021" <= data[:4] <= "2026" else "2026"
    try:
        estimado = f"{float(valor) * 1.1:.2f}"
    except ValueError:
        estimado = ""
    return {
        "id": f"{cnpj}-{ano}-{seq}-1-1",
        "orgao": f"MUNICIPIO DE {municipio.upper()}",
        "unidade": "SECRETARIA MUNICIPAL DE ADMINISTRACAO",
        "uf": uf,
        "municipio": municipio,
        "data_publicacao": data,
        "data_resultado": data,
        "numero_item": "1",
        "descricao": descricao,
        "info_complementar": "",
        "cpu": cpu,
        "geracao": geracao,
        "ram_gb": ram,
        "ssd_gb": ssd,
        "tela_pol": tela,
        "unidade_medida": "UNIDADE",
        "quantidade": "10",
        "valor_estimado": estimado,
        "valor_unitario": valor,
        "link": f"https://pncp.gov.br/app/editais/{cnpj}/{ano}/{seq}" if link is None else link,
        "api_resultado": (f"https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}"
                          "/itens/1/resultados"),
        "status": status,
        "motivo_descarte": motivo,
        "outlier_iqr": "False",
        "_fica": fica,
    }


_LINHAS_NOTEBOOKS = [
    # --- SC, válidas (8): quatro "i5 8GB 256GB" com atributos completos, uma com
    # atributos parciais, uma i7, uma celeron e uma sem atributos.
    _nb(1, "SC", "Florianópolis", "2026-03-12",
        'NOTEBOOK PROCESSADOR INTEL CORE I5 13ª GERAÇÃO, MEMÓRIA RAM 8GB DDR4, SSD 256GB NVME, '
        'TELA 15,6" FULL HD, WINDOWS 11 PRO', "4200.0",
        "Core i5-1335u", "13", "8", "256", "15.6"),
    _nb(2, "SC", "Blumenau", "2026-05-20",
        "Notebook Intel Core i5 12ª geração, 8 GB de RAM, SSD de 256 GB, tela 15.6 polegadas",
        "4350.0", "Core i5-1235U", "12", "8", "256", "15.6"),
    _nb(3, "SC", "Joinville", "2026-07-02", 'NOTEBOOK I5 8GB SSD 256GB TELA 14"', "4100.0",
        "i5", "13", "8", "256", "14"),
    _nb(4, "SC", "Chapecó", "2025-11-18",
        "Computador portátil tipo notebook, processador Core i5-1235U, 8GB RAM, "
        "armazenamento SSD 256GB, tela 15,6", "4480.0",
        "Core i5-1235U", "12", "8", "256", "15.6"),
    _nb(5, "SC", "Presidente Getúlio", "2026-12-01",
        "NOTEBOOK - PROCESSADOR INTEL CORE I5-1334U, MEMÓRIA CONFORME TERMO DE REFERÊNCIA",
        "4200.0", "Core i5-1334u", "13"),
    _nb(6, "SC", "Lages", "2026-02-09", "NOTEBOOK CORE I7 16GB RAM SSD 512GB TELA 15,6 POLEGADAS",
        "6900.0", "Core i7-1355U", "13", "16", "512", "15.6"),
    _nb(7, "SC", "Criciúma", "2026-04-15", 'Notebook Intel Celeron, 4GB RAM, SSD 128GB, tela 14"',
        "2300.0", "celeron", "", "4", "128", "14"),
    _nb(8, "SC", "Itajaí", "2026-06-30", "NOTEBOOK CONFORME ESPECIFICAÇÕES DO TERMO DE REFERÊNCIA",
        "3900.0"),
    # --- Outras UFs, válidas (20).
    _nb(9, "PR", "Curitiba", "2026-01-20", 'NOTEBOOK INTEL CORE I5, 8GB RAM, SSD 256GB, TELA 15,6"',
        "4300.0", "Core i5-1235U", "12", "8", "256", "15.6"),
    _nb(10, "PR", "Maringá", "2025-12-05", "Notebook Core i5 8GB SSD 512GB 15,6 polegadas",
        "4700.0", "Core i5-1334U", "13", "8", "512", "15.6"),
    _nb(11, "RS", "Porto Alegre", "2026-03-03", "NOTEBOOK I5 8GB 256GB SSD TELA 14 POLEGADAS",
        "4050.0", "Core i5-1135G7", "11", "8", "256", "14"),
    _nb(12, "RS", "Caxias do Sul", "2026-08-21",
        "NOTEBOOK CORE I7 13ª GERAÇÃO 16GB SSD 512GB TELA 15.6", "7200.0",
        "Core i7-1355U", "13", "16", "512", "15.6"),
    _nb(13, "SP", "São Paulo", "2026-09-10",
        "Notebook processador Intel Core i7, 16 GB, SSD 512 GB, tela 14 polegadas", "7500.0",
        "Core i7-1365U", "13", "16", "512", "14"),
    _nb(14, "SP", "Campinas", "2026-02-27", "NOTEBOOK INTEL CORE I3 8GB SSD 256GB TELA 15,6",
        "3400.0", "Core i3-1215U", "12", "8", "256", "15.6"),
    _nb(15, "SP", "Santos", "2025-12-19", "NOTEBOOK I3 4GB SSD 128GB 14 POLEGADAS", "2900.0",
        "Core i3-1115G4", "11", "4", "128", "14"),
    _nb(16, "MG", "Belo Horizonte", "2026-04-08",
        "NOTEBOOK AMD RYZEN 5 7520U, 8GB RAM, SSD 256GB, TELA 15,6", "3800.0",
        "AMD Ryzen 5 7520U", "", "8", "256", "15.6"),
    _nb(17, "MG", "Uberlândia", "2026-10-14", "Notebook Ryzen 7, 16GB, SSD 512GB, tela 15.6",
        "5600.0", "Ryzen 7 5700U", "", "16", "512", "15.6"),
    _nb(18, "RJ", "Rio de Janeiro", "2026-05-06", "NOTEBOOK CORE I5 16GB SSD 512GB TELA 15,6",
        "5200.0", "Core i5-1345U", "13", "16", "512", "15.6"),
    _nb(19, "BA", "Salvador", "2026-01-29", "NOTEBOOK CELERON 4GB 128GB SSD TELA 14", "2100.0",
        "celeron", "", "4", "128", "14"),
    _nb(20, "BA", "Feira de Santana", "2026-07-17",
        "Notebook Intel Pentium Silver, 8GB RAM, SSD 128GB, tela 14 polegadas", "2600.0",
        "Pentium Silver N6000", "", "8", "128", "14"),
    _nb(21, "GO", "Goiânia", "2026-11-03",
        "NOTEBOOK INTEL CORE ULTRA 7 155H, 16GB, SSD 512GB, TELA 14", "8900.0",
        "Core Ultra 7 155H", "1", "16", "512", "14"),
    _nb(22, "DF", "Brasília", "2026-06-12",
        "NOTEBOOK CORE I5 8GB SSD 256GB TELA 15,6 WINDOWS 11 PRO", "4600.0",
        "Core i5-1335U", "13", "8", "256", "15.6"),
    _nb(23, "PE", "Recife", "2026-08-01",
        "NOTEBOOK I5 8GB SSD 256GB 15,6 POLEGADAS COM GARANTIA ON-SITE DE 60 MESES", "9800.0",
        "Core i5-1335U", "13", "8", "256", "15.6"),
    _nb(24, "CE", "Fortaleza", "2026-03-25", "Notebook i5, 8GB, SSD 256GB, 15,6", "2400.0",
        "Core i5-1135G7", "11", "8", "256", "15.6"),
    _nb(25, "PA", "Belém", "2026-09-29", "NOTEBOOK PROCESSADOR I5, MEMORIA 8GB, SSD 256GB",
        "4400.0"),
    _nb(26, "AM", "Manaus", "2026-10-22", "NOTEBOOK CORE I7 13ª GERAÇÃO 16GB SSD 1TB TELA 15,6",
        "7800.0", "Core i7-13620H", "13", "16", "1024", "15.6"),
    _nb(27, "MT", "Cuiabá", "2026-02-14", "NOTEBOOK I3 8GB SSD 256GB TELA 14", "3300.0",
        "Core i3-1215U", "12", "8", "256", "14.0"),
    _nb(28, "ES", "Vitória", "2026-05-28", "NOTEBOOK CORE I5 8GB SSD 256GB TELA 15,6", "4250.5",
        "Core i5-1235U", "12", "8", "256", "15.6"),
    # --- Fora da Base_Notebooks (16).
    # Datas malformadas que o pandas 3 aceita, em linhas "valido".
    _nb(29, "SC", "Florianópolis", "0006-06-17", "NOTEBOOK CORE I5 8GB SSD 256GB TELA 15,6",
        "4200.0", "Core i5-1235U", "12", "8", "256", "15.6", fica=False),
    _nb(30, "RS", "Pelotas", "1858-11-17", "NOTEBOOK CORE I5 8GB SSD 256GB", "4300.0",
        "Core i5-1235U", "12", "8", "256", fica=False),
    # Status "descartado", com datas e valores válidos.
    _nb(31, "SC", "São José", "2026-04-02", "MOCHILA PARA NOTEBOOK 15,6 POLEGADAS", "150.0",
        status="descartado", motivo="acessorio_ou_servico:mochila", fica=False),
    _nb(32, "PR", "Londrina", "2026-03-18", "NOTEBOOK I3 4GB SSD 128GB", "899.0",
        "Core i3-1115G4", "11", "4", "128", status="descartado",
        motivo="valor_incompativel_<1200", fica=False),
    _nb(33, "SP", "Ribeirão Preto", "2025-03-10", "NOTEBOOK CORE I5 8GB SSD 256GB", "4000.0",
        "Core i5-1135G7", "11", "8", "256", status="descartado", motivo="fora_janela_12m",
        fica=False),
    _nb(34, "SC", "Tubarão", "2026-05-11", "IMPRESSORA MULTIFUNCIONAL COMPATÍVEL COM NOTEBOOK",
        "1500.0", status="descartado", motivo="notebook_so_citado_na_descricao", fica=False),
    # Valor unitário zero, não numérico, vazio e negativo.
    _nb(35, "MG", "Juiz de Fora", "2026-06-03", "NOTEBOOK CORE I5 8GB SSD 256GB", "0",
        "Core i5-1235U", "12", "8", "256", fica=False),
    _nb(36, "BA", "Vitória da Conquista", "2026-07-08", "NOTEBOOK CORE I5 8GB SSD 256GB", "abc",
        "Core i5-1235U", "12", "8", "256", fica=False),
    _nb(37, "SC", "Palhoça", "2026-08-19", "NOTEBOOK CORE I5 8GB SSD 256GB", "",
        "Core i5-1235U", "12", "8", "256", fica=False),
    _nb(38, "CE", "Sobral", "2026-02-02", "NOTEBOOK CORE I5 8GB SSD 256GB", "-3500.0",
        "Core i5-1235U", "12", "8", "256", fica=False),
    # Link inválido: CNPJ com 13 dígitos e link vazio.
    _nb(39, "SC", "Brusque", "2026-09-15", "NOTEBOOK CORE I5 8GB SSD 256GB", "4150.0",
        "Core i5-1235U", "12", "8", "256",
        link="https://pncp.gov.br/app/editais/8310243400013/2026/39", fica=False),
    _nb(40, "RJ", "Niterói", "2026-10-09", "NOTEBOOK CORE I5 8GB SSD 256GB", "4500.0",
        "Core i5-1235U", "12", "8", "256", link="", fica=False),
    # Antes de 2021-04-01, data impossível, data futura e formato DD/MM/AAAA.
    _nb(41, "GO", "Anápolis", "2021-03-31", "NOTEBOOK CORE I5 8GB SSD 256GB", "3500.0",
        "Core i5-1135G7", "11", "8", "256", fica=False),
    _nb(42, "DF", "Brasília", "2026-02-30", "NOTEBOOK CORE I5 8GB SSD 256GB", "4400.0",
        "Core i5-1235U", "12", "8", "256", fica=False),
    _nb(43, "PE", "Olinda", "2999-01-01", "NOTEBOOK CORE I5 8GB SSD 256GB", "4300.0",
        "Core i5-1235U", "12", "8", "256", fica=False),
    _nb(44, "AM", "Parintins", "15/03/2026", "NOTEBOOK CORE I5 8GB SSD 256GB", "4300.0",
        "Core i5-1235U", "12", "8", "256", fica=False),
]

# Ids das linhas que entram na Base_Notebooks, na ordem do arquivo.
IDS_NOTEBOOKS_VALIDOS = tuple(l["id"] for l in _LINHAS_NOTEBOOKS if l["_fica"])
# Ids das linhas que o carregador deve descartar.
IDS_NOTEBOOKS_DESCARTADOS = tuple(l["id"] for l in _LINHAS_NOTEBOOKS if not l["_fica"])
# Nº de linhas válidas de SC (4 delas "i5 8GB 256GB" com atributos completos).
N_NOTEBOOKS_VALIDOS_SC = sum(1 for l in _LINHAS_NOTEBOOKS if l["_fica"] and l["uf"] == "SC")


def notebooks_sinteticos() -> pd.DataFrame:
    """Nova cópia da base sintética (só texto), com as colunas de `COLUNAS_NOTEBOOKS_LIMPO`.

    Serve em nível de módulo para testes do Hypothesis (sem fixture por função).
    """
    linhas = [{c: l[c] for c in COLUNAS_NOTEBOOKS_LIMPO} for l in _LINHAS_NOTEBOOKS]
    return pd.DataFrame(linhas, columns=list(COLUNAS_NOTEBOOKS_LIMPO), dtype=str)


def gravar_notebooks_sinteticos(caminho: Path | str, df: pd.DataFrame | None = None) -> Path:
    """Grava a base sintética (ou `df`) como CSV UTF-8, no formato da cópia limpa."""
    caminho = Path(caminho)
    (notebooks_sinteticos() if df is None else df).to_csv(caminho, index=False, encoding="utf-8")
    return caminho


@pytest.fixture
def notebooks_sinteticos_df() -> pd.DataFrame:
    return notebooks_sinteticos()


@pytest.fixture
def csv_notebooks_sinteticos(tmp_path: Path) -> Path:
    """Caminho de um `notebooks_limpo.csv` sintético em `tmp_path`."""
    return gravar_notebooks_sinteticos(tmp_path / "notebooks_limpo.csv")


@pytest.fixture
def base_notebooks_sintetica(csv_notebooks_sinteticos: Path):
    """`busca.BaseNotebooks` carregada do CSV sintético por `busca.carregar_notebooks`."""
    import busca
    return busca.BaseNotebooks(busca.carregar_notebooks(csv_notebooks_sinteticos))


# ---------------------------------------------------------------------------
# Cliente Anthropic falso para agente.responder
# ---------------------------------------------------------------------------

@dataclass
class BlocoTextoFalso:
    """Bloco "text" de uma resposta do Claude."""
    text: str
    type: str = "text"


@dataclass
class BlocoFerramentaFalso:
    """Bloco "tool_use" de uma resposta do Claude."""
    id: str
    name: str
    input: Any
    type: str = "tool_use"


@dataclass
class RespostaLLMFalsa:
    """Resposta de `messages.create` com os campos que o agente lê."""
    content: list
    stop_reason: str = "end_turn"
    role: str = "assistant"
    type: str = "message"
    model: str = "modelo-falso"


_IDS_TOOL_USE = itertools.count(1)


def bloco_texto(texto: str) -> BlocoTextoFalso:
    return BlocoTextoFalso(texto)


def bloco_ferramenta(nome: str, entrada: Any = None, id: str | None = None) -> BlocoFerramentaFalso:
    """Pedido de ferramenta; sem `id`, recebe um id novo ("toolu_falso_N")."""
    return BlocoFerramentaFalso(id or f"toolu_falso_{next(_IDS_TOOL_USE)}", nome,
                                {} if entrada is None else entrada)


def resposta_llm(*blocos: Any) -> RespostaLLMFalsa:
    """Resposta com os blocos dados (texto puro vira bloco text).

    `stop_reason` é "tool_use" se algum bloco pede ferramenta, senão "end_turn".
    """
    conteudo = [bloco_texto(b) if isinstance(b, str) else b for b in blocos]
    pede = any(getattr(b, "type", None) == "tool_use" for b in conteudo)
    return RespostaLLMFalsa(conteudo, "tool_use" if pede else "end_turn")


# Status HTTP usado ao montar cada erro de status do SDK (padrão 500).
_STATUS_ERRO_SDK = {"BadRequestError": 400, "AuthenticationError": 401, "PermissionDeniedError": 403,
                    "NotFoundError": 404, "RateLimitError": 429, "InternalServerError": 500,
                    "OverloadedError": 529}


def erro_sdk(classe: str | type = "AuthenticationError", mensagem: str = "erro falso do SDK") -> Exception:
    """Instância de um erro do SDK anthropic, montada como o cliente real a levanta.

    `classe` é o nome (por exemplo "RateLimitError", "APIConnectionError",
    "APITimeoutError", "NotFoundError") ou a própria classe.
    """
    import anthropic
    try:   # o SDK anthropic 2.x usa o httpx2; versões anteriores, o httpx
        import httpx2 as httpx_sdk
    except ImportError:
        import httpx as httpx_sdk

    cls = getattr(anthropic, classe) if isinstance(classe, str) else classe
    pedido = httpx_sdk.Request("POST", "https://api.anthropic.com/v1/messages")
    if issubclass(cls, anthropic.APIStatusError):
        resposta = httpx_sdk.Response(_STATUS_ERRO_SDK.get(cls.__name__, 500), request=pedido)
        return cls(mensagem, response=resposta, body=None)
    if issubclass(cls, anthropic.APIConnectionError):   # inclui APITimeoutError
        return cls(request=pedido)
    if issubclass(cls, anthropic.APIError):
        return cls(mensagem, pedido, body=None)
    return cls(mensagem)


class ClienteLLMFalso:
    """Cliente Anthropic falso: `cliente.messages.create(**kwargs)` segue um roteiro.

    `roteiro` pode ser:
    - uma sequência de passos, consumidos em ordem, um por chamada; ou
    - uma função `roteiro(n, kwargs)` que devolve o passo da n-ésima chamada
      (n começa em 0), útil para um roteiro que sempre pede ferramentas ou que
      lê os `tool_result` recebidos.

    Cada passo é:
    - texto (str): resposta final com um bloco text;
    - um bloco ou uma lista/tupla de blocos (`bloco_texto`, `bloco_ferramenta`
      ou str): resposta com esses blocos;
    - uma `RespostaLLMFalsa`, devolvida como está;
    - uma exceção, instância ou classe, levantada (por exemplo `erro_sdk("RateLimitError")`).

    `chamadas` guarda uma cópia profunda dos kwargs de cada chamada (model,
    max_tokens, system, tools e messages), registrada antes de responder ou
    levantar. Chamar além do fim de um roteiro em lista falha com AssertionError.
    """

    def __init__(self, roteiro: Any = ()) -> None:
        self._funcao = roteiro if callable(roteiro) else None
        self._passos = [] if callable(roteiro) else list(roteiro)
        self.chamadas: list[dict] = []
        self.messages = SimpleNamespace(create=self._criar)

    def _criar(self, **kwargs: Any) -> RespostaLLMFalsa:
        n = len(self.chamadas)
        self.chamadas.append(copy.deepcopy(kwargs))
        if self._funcao is not None:
            passo = self._funcao(n, kwargs)
        else:
            if n >= len(self._passos):
                raise AssertionError(
                    f"ClienteLLMFalso: chamada {n + 1} além do roteiro de {len(self._passos)} passos")
            passo = self._passos[n]
        if isinstance(passo, BaseException) or (
                isinstance(passo, type) and issubclass(passo, BaseException)):
            raise passo
        if isinstance(passo, RespostaLLMFalsa):
            return passo
        if isinstance(passo, (list, tuple)):
            return resposta_llm(*passo)
        return resposta_llm(passo)

    @property
    def n_chamadas(self) -> int:
        return len(self.chamadas)

    def conteudo_enviado(self) -> str:
        """Tudo o que foi enviado nas chamadas, em JSON, para procurar valores proibidos."""
        return json.dumps(self.chamadas, ensure_ascii=False, default=repr)


@pytest.fixture
def cliente_llm_falso() -> type[ClienteLLMFalso]:
    """A classe ClienteLLMFalso, para montar o cliente com o roteiro de cada teste."""
    return ClienteLLMFalso
