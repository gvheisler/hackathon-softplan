"""API HTTP do agente Revisa Preço, consumida pelo painel Etto (rota /revisar).

Expõe `agente.responder` sem mudar o agente: mesmo prompt, mesmas ferramentas
(`buscar_precos` e `buscar_normas`), mesma guarda de números.

Rodar (dentro de `revisa-preco/`, com o `.env` preenchido):

    uvicorn api:app --port 8000

Endpoints:

    GET  /saude       {"ok", "llm_configurado", "base": {n_linhas, n_ufs, inicio, fim}}
    POST /responder   {"pergunta": str, "historico": [{"role": "user"|"assistant", "content": str}]}
                      → {"texto", "dashboard", "fontes", "ferramentas",
                         "numeros_nao_verificados", "erro"}

Status de /responder: 200 em sucesso (inclusive no limite de chamadas, com o
texto avisando); 503 sem LLM configurado; 400 com pergunta vazia; 502 quando a
API do Claude falha. O corpo tem sempre o mesmo formato, com `texto` pronto
para exibir.

Autenticação opcional: com `REVISA_PRECO_TOKEN` definido, /responder exige
`Authorization: Bearer <token>`. O painel manda o mesmo valor (variável
`REVISA_PRECO_TOKEN` do Next). /saude fica aberta.

A chave do LLM nunca sai por esta API.
"""

from __future__ import annotations

import hmac
import os
from contextlib import asynccontextmanager
from typing import Any, Literal

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

import agente

MAX_CHARS = 4000
MAX_HISTORICO = 40


class Mensagem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=MAX_CHARS)


class Pergunta(BaseModel):
    pergunta: str = Field(max_length=MAX_CHARS)
    historico: list[Mensagem] = Field(default_factory=list, max_length=MAX_HISTORICO)


@asynccontextmanager
async def _ciclo(_: FastAPI):
    # Carrega a base e o índice TF-IDF na subida, e não na primeira pergunta.
    agente.system_prompt()
    yield


app = FastAPI(title="Revisa Preço", version="1.0", lifespan=_ciclo)


def _token_esperado() -> str | None:
    return (os.getenv("REVISA_PRECO_TOKEN") or "").strip() or None


def _autorizar(authorization: str | None) -> None:
    esperado = _token_esperado()
    if not esperado:
        return
    recebido = (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(recebido.encode(), esperado.encode()):
        raise HTTPException(status_code=401, detail="token inválido")


def _status(erro: str | None) -> int:
    if not erro:
        return 200
    if erro.startswith("LLM não configurado"):
        return 503
    if erro == "pergunta vazia":
        return 400
    return 502   # erro do SDK anthropic (conexão, chave, limite, modelo)


def corpo_resposta(resposta: dict) -> dict[str, Any]:
    """Recorte de `agente.responder` para o painel: sem as saídas brutas das ferramentas."""
    return {
        "texto": resposta["texto"],
        "dashboard": resposta["dashboard"],
        "fontes": agente.fontes_da_resposta(resposta),
        "ferramentas": [c["nome"] for c in resposta["chamadas"]],
        "numeros_nao_verificados": resposta["numeros_nao_verificados"],
        "erro": resposta["erro"],
    }


@app.get("/saude")
def saude() -> dict[str, Any]:
    chave, modelo = agente.configuracao()
    return {"ok": True, "llm_configurado": bool(chave and modelo), "base": agente.resumo_base()}


@app.post("/responder")
def responder(corpo: Pergunta, authorization: str | None = Header(default=None)) -> JSONResponse:
    _autorizar(authorization)
    historico = [m.model_dump() for m in corpo.historico]
    resposta = agente.responder(corpo.pergunta, historico)
    return JSONResponse(corpo_resposta(resposta), status_code=_status(resposta["erro"]))


class ChamadaFerramenta(BaseModel):
    entrada: dict[str, Any] = Field(default_factory=dict)


@app.post("/ferramentas/{nome}")
def ferramenta(nome: str, corpo: ChamadaFerramenta,
               authorization: str | None = Header(default=None)) -> dict[str, Any]:
    """Executa uma ferramenta do agente sem passar pelo LLM.

    Usado pelo chat do painel (/api/chat), que tem o próprio loop com o Claude e
    chama `buscar_normas` daqui. Erros de entrada voltam no corpo, no campo "erro".
    """
    _autorizar(authorization)
    if nome not in agente.FERRAMENTAS:
        raise HTTPException(status_code=404, detail=f"ferramenta desconhecida: {nome}")
    return agente.despachar(nome, corpo.entrada)
