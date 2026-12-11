"""Testes da API HTTP (`api.py`) com o cliente Anthropic falso: sem rede e sem chave real."""

import pytest
from fastapi.testclient import TestClient

import agente
import api
from conftest import bloco_ferramenta, erro_sdk


@pytest.fixture
def configurado(monkeypatch):
    monkeypatch.setenv("LLM_API_KEY", "chave-de-teste")
    monkeypatch.setenv("LLM_MODEL", "modelo-de-teste")
    monkeypatch.delenv("REVISA_PRECO_TOKEN", raising=False)


@pytest.fixture
def usar_cliente(monkeypatch, cliente_llm_falso):
    """Faz `agente.responder` usar um ClienteLLMFalso com o roteiro dado."""
    def montar(roteiro):
        cliente = cliente_llm_falso(roteiro)
        monkeypatch.setattr(agente.anthropic, "Anthropic", lambda **_: cliente)
        return cliente
    return montar


@pytest.fixture
def http():
    with TestClient(api.app) as c:
        yield c


def test_saude_informa_base_e_configuracao(http, configurado):
    r = http.get("/saude")
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["ok"] is True and corpo["llm_configurado"] is True
    assert set(corpo["base"]) == {"n_linhas", "n_ufs", "inicio", "fim"}


def test_responder_executa_ferramenta_e_devolve_dashboard(http, configurado, usar_cliente):
    cliente = usar_cliente([
        [bloco_ferramenta("buscar_precos",
                          {"descricao": "notebook i5 8GB SSD 256GB", "preco_referencia": 4500})],
        "Resultado da análise.",
    ])
    r = http.post("/responder", json={"pergunta": "notebook i5 8GB SSD 256GB, R$ 4.500",
                                       "historico": [{"role": "user", "content": "oi"},
                                                     {"role": "assistant", "content": "olá"}]})
    assert r.status_code == 200
    corpo = r.json()
    assert set(corpo) == {"texto", "dashboard", "fontes", "ferramentas",
                          "numeros_nao_verificados", "erro"}
    assert corpo["texto"] == "Resultado da análise."
    assert corpo["erro"] is None
    assert corpo["ferramentas"] == ["buscar_precos"]
    assert corpo["dashboard"]["escopo"] in ("SC", "nacional")
    assert corpo["dashboard"]["preco_referencia"] == 4500
    assert all(f.startswith("https://pncp.gov.br/") for f in corpo["fontes"])
    # histórico vai ao modelo antes da pergunta atual
    primeira = cliente.chamadas[0]["messages"]
    assert [m["role"] for m in primeira] == ["user", "assistant", "user"]
    assert "chave-de-teste" not in r.text


def test_numero_inventado_vem_marcado(http, configurado, usar_cliente):
    usar_cliente(["O preço ideal é R$ 9.999,00."])
    corpo = http.post("/responder", json={"pergunta": "quanto custa?"}).json()
    assert corpo["numeros_nao_verificados"] == ["R$ 9.999,00"]


def test_sem_llm_configurado_devolve_503(http, monkeypatch):
    for v in ("LLM_API_KEY", "ANTHROPIC_API_KEY", "LLM_MODEL", "REVISA_PRECO_TOKEN"):
        monkeypatch.delenv(v, raising=False)
    r = http.post("/responder", json={"pergunta": "notebook i5"})
    assert r.status_code == 503
    assert r.json()["texto"] == agente.MSG_NAO_CONFIGURADO


def test_pergunta_vazia_devolve_400(http, configurado):
    assert http.post("/responder", json={"pergunta": "   "}).status_code == 400


def test_falha_da_api_do_claude_devolve_502(http, configurado, usar_cliente):
    usar_cliente([erro_sdk("RateLimitError")])
    r = http.post("/responder", json={"pergunta": "notebook i5"})
    assert r.status_code == 502
    assert r.json()["erro"] == "RateLimitError"


def test_token_exigido_quando_definido(http, configurado, usar_cliente, monkeypatch):
    monkeypatch.setenv("REVISA_PRECO_TOKEN", "segredo")
    usar_cliente(["ok"])
    assert http.post("/responder", json={"pergunta": "oi"}).status_code == 401
    assert http.post("/responder", json={"pergunta": "oi"},
                     headers={"Authorization": "Bearer errado"}).status_code == 401
    r = http.post("/responder", json={"pergunta": "oi"}, headers={"Authorization": "Bearer segredo"})
    assert r.status_code == 200


def test_historico_com_papel_invalido_e_recusado(http, configurado):
    r = http.post("/responder", json={"pergunta": "oi", "historico": [{"role": "system", "content": "x"}]})
    assert r.status_code == 422


def test_ferramenta_buscar_normas_sem_llm(http, monkeypatch):
    monkeypatch.delenv("REVISA_PRECO_TOKEN", raising=False)
    r = http.post("/ferramentas/buscar_normas", json={"entrada": {"pergunta": "pesquisa de preços art. 23"}})
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["ferramenta"] == "buscar_normas"
    assert "erro" not in corpo and corpo["n_trechos"] > 0


def test_ferramenta_desconhecida_e_token(http, monkeypatch):
    monkeypatch.delenv("REVISA_PRECO_TOKEN", raising=False)
    assert http.post("/ferramentas/apagar_tudo", json={"entrada": {}}).status_code == 404
    monkeypatch.setenv("REVISA_PRECO_TOKEN", "segredo")
    assert http.post("/ferramentas/buscar_normas", json={"entrada": {"pergunta": "x"}}).status_code == 401
