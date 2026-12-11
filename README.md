# Etto

Pesquisa de preços para o ETP com dados oficiais do PNCP (Lei nº 14.133/2021, art. 23, §1º, II; IN SEGES nº 65/2021).

Projeto do hackathon Softplan.

## Estrutura

```
etto/           Next.js 16: páginas, componentes, rotas /api (front e back no mesmo app)
revisa-preco/   agente Python (Claude + ferramentas de preço e normas) servido por FastAPI; atende a tela /revisar
```

Dentro de `etto/src`:

```
app/                 rotas (/, /pesquisa, /revisar) e design system (globals.css)
components/ui/       componentes base no padrão shadcn (Button, Badge, Card, Accordion, Tabs, Checkbox, Input)
components/landing/  seções da página inicial
components/research/ protótipo /pesquisa: busca, carregamento, dashboard e chat
lib/research/        dados ilustrativos e assistente simulado (troca pela API real depois)
content/             textos e dados ilustrativos
config/site.ts       nome, rota do protótipo e campos a preencher (time, caso)
core/                regra de negócio em TypeScript puro, sem dependência do Next:
                     mediana, quartis (método do Excel), cerca de Tukey, análise da pesquisa,
                     texto do ETP e mapa de preços (CSV), sempre por template;
                     parser de spec de computador, equivalência, janela de 12 meses
server/              backend (Node, sem Next): base SQLite, cliente do PNCP, coleta,
                     pesquisa (cache-aside) e o loop do chat com Claude
app/api/             rotas /api/pesquisa, /api/chat, /api/coleta e /api/revisar
components/revisar/  tela /revisar (revisão do preço de referência pelo agente Python)
```

Fora de `src`: `prompts/system.md` (system prompt do chat), `data/seed/` (base inicial versionada), `scripts/coletar.ts` (refresh manual).

`src/core` e `src/server` não importam nada do Next: dá para extrair para um serviço próprio sem alterações.

## Rodando local

Requer Node.js 22.18+ (`node:sqlite` e TypeScript nativo nos testes e scripts) e Python 3.12+ (agente de `/revisar`).

```bash
cd etto
npm install
echo "ANTHROPIC_API_KEY=sua-chave" > .env.local   # uma chave só, para o chat e para o agente
npm run dev
```

`npm run dev` sobe o painel (Next) e o agente Python (`revisa-preco/`, porta 8000) juntos. Na primeira vez ele cria `revisa-preco/.venv` e instala as dependências (1 a 2 minutos). Sem Python, o painel sobe sozinho e só `/revisar` fica indisponível. Para subir só o Next: `npm run dev:next`.

Abra http://localhost:3000 (pesquisa em `/pesquisa`, revisão em `/revisar`).

| Script (em `etto/`) | O que faz                                       |
| ------------------- | ----------------------------------------------- |
| `npm run dev`       | painel + agente Python juntos                   |
| `npm run dev:next`  | só o painel (Next)                              |
| `npm run build`     | build de produção                               |
| `npm test`          | testes de `src/core` e `src/server` (node:test) |
| `npm run coleta`    | refresh da base a partir do PNCP                |
| `npm run typecheck` | TypeScript                                      |
| `npm run lint`      | ESLint                                          |
| `npm run format`    | Prettier                                        |

## Backend de preços

Nicho do MVP: **computadores** (notebook, desktop, all-in-one e chromebook, cada um numa categoria separada). O usuário digita **um** produto com a especificação, sem quantidade: `computador i3 16gb`, `notebook i5 16gb ssd 512`.

```
consulta ──► parseSpec (categoria, CPU, geração, RAM, armazenamento, tela)
         ──► base local (SQLite): preços válidos da categoria, resultado nos últimos 12 meses
         ──► compararSpec: exata (tudo confirmado) | parcial (descrição omite algo) | incompatível
         ──► poucos preços exatos?  sim → coleta no PNCP agora (prazo 20 s), grava, relê
                                    base velha (> 24 h)? → responde já e atualiza depois (after())
         ──► analyzePrices (Tukey, mín. 3) ──► resposta no formato do dashboard
```

- **Janela**: só resultados com data entre hoje − 12 meses e hoje (IN SEGES 65/2021, art. 5º, II). Data futura (erro de cadastro no PNCP) não entra.
- **Equivalência**: campos que o usuário pediu precisam bater; os que ele não pediu não restringem. Com menos de 3 exatos, entram os parciais e a resposta avisa.
- **Ruído**: acessório, serviço, móvel, peça e "compatível com notebook" no meio da descrição são descartados e ficam gravados com o motivo.
- **Duplicatas** (republicação, ata repetida): mesmo fornecedor + órgão + descrição + valor; fica a mais recente.
- **Coleta incremental**: busca editais por termo (mais recentes primeiro), pula compras varridas há menos de 7 dias, uma coleta por categoria por vez.

| Rota                                  | O que faz                                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET /api/pesquisa?q=...`             | pesquisa; `offline=1` usa só a base local; 422 se a consulta não for de computador               |
| `POST /api/chat`                      | chat com Claude (tool use + streaming NDJSON); 503 sem chave, e a tela usa o assistente simulado |
| `GET /api/coleta[?categoria=desktop]` | refresh periódico; exige `Authorization: Bearer $CRON_SECRET`                                    |

A base sobe sozinha na primeira consulta a partir de `data/seed/precos-pncp.json.gz` (preços reais do PNCP). Para atualizar à mão: `npm run coleta -- --categoria desktop --paginas 40 --prazo-min 10`. SQLite é do protótipo: o repositório (`src/server/repositorio.ts`) é a fronteira para trocar por Postgres.

### Chat

`/api/chat` usa o Claude (`ANTHROPIC_MODEL`, padrão `claude-sonnet-5-5`) com as tools de `src/server/chat/tools.ts`: `pesquisar_precos`, `analisar_pesquisa_atual` e as ações na tela `desconsiderar_precos`, `restaurar_precos`, `abrir_documento`. O modelo nunca calcula: os números vêm das tools. O system prompt fica em `etto/prompts/system.md` (placeholder; os comentários HTML não vão para o modelo). Variáveis em `etto/.env.example`.

## Revisão do preço de referência (`/revisar`)

A tela `/revisar` recebe o item e o preço de referência que o servidor já tem. Ela pergunta ao agente Python em `revisa-preco/` se esse preço está no mercado e mostra:

- a classificação: acima, abaixo, coerente ou dados insuficientes;
- a mediana, a faixa Q1 a Q3 e os limites do IQR;
- as compras similares, com prioridade para SC;
- a resposta do agente, com a base legal e a seção "O que revisar";
- um chat para perguntas de acompanhamento.

```
/revisar ──► POST /api/revisar (Next, só repassa) ──► POST {REVISA_PRECO_URL}/responder (FastAPI)
                                                     └─► agente.responder: Claude + buscar_precos / buscar_normas
```

Local, `npm run dev` já sobe o serviço e aponta `REVISA_PRECO_URL` para ele, repassando `ANTHROPIC_API_KEY` e `ANTHROPIC_MODEL` de `etto/.env.local` (o agente usa `claude-sonnet-5-5` se nada for definido). Para subir o serviço à parte, veja `revisa-preco/README.md`. Sem `REVISA_PRECO_URL`, `/api/revisar` responde 503 e a tela mostra o aviso.

| Rota                | O que faz                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------- |
| `POST /api/revisar` | `{ pergunta, historico: [{ role, text }] }` → resposta do agente (texto, dashboard, fontes) |

## Deploy na Vercel

1. vercel.com/new → importar este repositório.
2. **Root Directory: `etto`**.
3. Deploy.
4. Para a tela `/revisar`: suba `revisa-preco/` em outro host (ver o `Dockerfile` dele). Depois, defina `REVISA_PRECO_URL` e `REVISA_PRECO_TOKEN` nas variáveis do projeto.

As funções rodam em São Paulo (`gru1`, em `etto/vercel.json`), perto do PNCP.

## Design system

- Paleta clara navy (`#0B1F3A`) + dourado (`#FFCD07`), em variáveis CSS (`etto/src/app/globals.css`).
- Formas arredondadas: botões, campos, chips e badges em pílula (`rounded-full`); cards com raio grande.
- Fonte Public Sans (via `next/font`). Animações respeitam `prefers-reduced-motion`.

Para adicionar componentes do shadcn: `cd etto && npx shadcn@latest add <componente>`.

## Pendências de conteúdo

- `etto/src/config/site.ts`: resumo do caso real.
- `/pesquisa`: busca e chat ligados nas rotas reais; se a API falhar, a busca cai nos dados ilustrativos e o chat no assistente simulado.
- Próximos passos: system prompt final, tool `consultar_norma`, servidor MCP (stdio) reaproveitando `src/server`, cron diário de `/api/coleta`.
