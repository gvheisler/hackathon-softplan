# Revisa Preço (agente Python)

Agente de IA que revisa o preço de referência de notebooks **antes da publicação do edital**. Ele usa o Claude com duas ferramentas:

- `buscar_precos`: preços homologados no PNCP (`data/notebooks_limpo.csv`). Usa as compras de SC quando há pelo menos 3 similares e, senão, a base nacional. Calcula a mediana, os quartis, os limites do IQR e os outliers, e classifica o preço de referência como `acima`, `abaixo`, `coerente` ou `dados insuficientes`.
- `buscar_normas`: trechos da Lei 14.133/2021, da IN SEGES/ME 65/2021, das IN 58/2022 e 81/2022, do Decreto Municipal 24.954/2023 e do Edital PE 459/2026 de Florianópolis (`data/kb/base_normas.json`).

O agente não calcula nada por conta própria: os números e as fontes vêm das ferramentas. `verificar_numeros` marca todo valor em R$ do texto que não aparece nas saídas delas.

No painel Etto, o agente atende a tela **`/revisar`**. O painel chama `POST /responder` desta API pela rota `etto/src/app/api/revisar/route.ts`.

## Configuração

Requer Python 3.12 ou mais novo.

```bash
cd revisa-preco
python -m venv .venv
.venv/bin/pip install -r requirements.txt      # Windows: .venv\Scripts\pip install -r requirements.txt
cp .env.example .env                           # preencha LLM_API_KEY e LLM_MODEL
```

O `.env` está no `.gitignore` e não deve ser versionado.

## Linha de comando

```bash
.venv/bin/python agente.py "notebook i5 8GB SSD 256GB, R$ 4.500"
```

## API HTTP (usada pelo painel)

```bash
.venv/bin/uvicorn api:app --port 8000
```

| Rota              | O que faz                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `GET /saude`      | `{ok, llm_configurado, base}`                                                                                                  |
| `POST /responder` | corpo `{pergunta, historico: [{role, content}]}`; devolve `{texto, dashboard, fontes, ferramentas, numeros_nao_verificados, erro}` |

Status de `/responder`:

| Status | Quando                                 |
| ------ | -------------------------------------- |
| 200    | sucesso                                |
| 400    | pergunta vazia                         |
| 401    | token errado                           |
| 502    | falha da API do Claude                 |
| 503    | `LLM_API_KEY` ou `LLM_MODEL` ausentes  |

Com `REVISA_PRECO_TOKEN` definido, `/responder` exige `Authorization: Bearer <token>`.

No painel (`etto/.env.local`):

```
REVISA_PRECO_URL=http://localhost:8000
REVISA_PRECO_TOKEN=            # o mesmo valor do serviço, se houver
```

### Deploy

A Vercel hospeda só o painel. Este serviço roda em outro lugar (Render, Railway, Fly.io, Cloud Run etc.) a partir do `Dockerfile`:

```bash
docker build -t revisa-preco .
docker run -p 8000:8000 -e LLM_API_KEY=... -e LLM_MODEL=claude-sonnet-5-5 -e REVISA_PRECO_TOKEN=... revisa-preco
```

Depois, defina `REVISA_PRECO_URL` e `REVISA_PRECO_TOKEN` no projeto da Vercel.

## Dados

| Script                | O que faz                                                                         |
| --------------------- | --------------------------------------------------------------------------------- |
| `baixar_dados.py`     | coleta do PNCP                                                                    |
| `limpar_notebooks.py` | gera `data/notebooks_limpo.csv` (sem colunas de fornecedor) a partir de `data/notebooks_pncp.csv` |
| `gerar_normas.py`     | gera `data/kb/base_normas.json`                                                   |

A especificação do agente está em `../.kiro/specs/revisa-preco/`.

## Testes

```bash
.venv/bin/python -m pytest tests
```
