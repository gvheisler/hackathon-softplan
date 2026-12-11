# Etto

Pesquisa de preços para o ETP com dados oficiais do PNCP (Lei nº 14.133/2021, art. 23, §1º, II; IN SEGES nº 65/2021).

Projeto do hackathon Softplan.

## Estrutura

```
etto/   Next.js 16: páginas, componentes, rotas /api (front e back no mesmo app)
```

Dentro de `etto/src`:

```
app/                 rotas (/, /pesquisa) e design system (globals.css)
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
app/api/             rotas /api/pesquisa, /api/chat e /api/coleta
```

Fora de `src`: `prompts/system.md` (system prompt do chat), `data/seed/` (base inicial versionada), `data/normas/` (base normativa do chat), `scripts/coletar.ts` (refresh manual) e `scripts/baixar-normas.ts`.

`src/core` e `src/server` não importam nada do Next: dá para extrair para um serviço próprio sem alterações.

## Rodando local

Requer Node.js 22.18+ (`node:sqlite` e TypeScript nativo nos testes e scripts).

```bash
cd etto
npm install
npm run dev
```

Abra http://localhost:3000.

| Script (em `etto/`) | O que faz                                       |
| ------------------- | ----------------------------------------------- |
| `npm run dev`       | servidor de desenvolvimento                     |
| `npm run build`     | build de produção                               |
| `npm test`          | testes de `src/core` e `src/server` (node:test) |
| `npm run coleta`    | refresh da base a partir do PNCP                |
| `npm run normas`    | baixa a Lei 14.133/2021 do Planalto             |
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

`/api/chat` usa o Claude (`ANTHROPIC_MODEL`, padrão `claude-sonnet-5-5`) com as tools de `src/server/chat/tools.ts`: `pesquisar_precos`, `analisar_pesquisa_atual`, `consultar_norma` e as ações na tela `desconsiderar_precos`, `restaurar_precos`, `abrir_documento`. O modelo nunca calcula: os números vêm das tools, e toda regra citada vem de `consultar_norma` com fonte e referência. O system prompt fica em `etto/prompts/system.md` (os comentários HTML não vão para o modelo). Variáveis em `etto/.env.example`.

### Base normativa (`consultar_norma`)

`src/server/normas/` divide os documentos de `etto/data/normas/` em trechos citáveis e busca com BM25 (em memória, sem dependência):

| Fonte (`id`)                                                   | Como é dividida                       | Referência devolvida     |
| -------------------------------------------------------------- | ------------------------------------- | ------------------------ |
| Lei 14.133/2021 (`lei_14133`)                                  | por artigo, texto vigente do Planalto | `art. 23`, link `#art23` |
| Decreto Municipal 24.954/2023, Florianópolis (`decreto_24954`) | por artigo                            | `art. 25`                |
| Edital PE 459/2026, Florianópolis (`edital_459`)               | por página, com anexo e item          | `p. 18, item 9.9.1`      |

- A lei não está versionada ainda: rode `npm run normas` (gera `data/normas/lei-14133-2021.txt`) e faça commit. Sem o arquivo, a primeira consulta tenta baixá-la do Planalto (15 s) e guarda em memória; `ETTO_NORMAS_OFFLINE=1` desliga isso. Enquanto a lei não estiver na base, a tool avisa o modelo para não citá-la de memória.
- Novo documento (manual, modelo de ETP, outro decreto): salve o `.txt` em `data/normas/` (páginas separadas por `\f`, como sai do `pdftotext`) e registre em `fontes.json`. Cabeçalho e rodapé repetidos são removidos sozinhos. Para aparecer como opção de filtro, inclua o `id` no `enum` da tool.

## Deploy na Vercel

1. vercel.com/new → importar este repositório.
2. **Root Directory: `etto`**.
3. Deploy.

As funções rodam em São Paulo (`gru1`, em `etto/vercel.json`), perto do PNCP.

## Design system

- Paleta clara navy (`#0B1F3A`) + dourado (`#FFCD07`), em variáveis CSS (`etto/src/app/globals.css`).
- Formas arredondadas: botões, campos, chips e badges em pílula (`rounded-full`); cards com raio grande.
- Fonte Public Sans (via `next/font`). Animações respeitam `prefers-reduced-motion`.

Para adicionar componentes do shadcn: `cd etto && npx shadcn@latest add <componente>`.

## Pendências de conteúdo

- `etto/src/config/site.ts`: resumo do caso real.
- `/pesquisa`: busca e chat ligados nas rotas reais; se a API falhar, a busca cai nos dados ilustrativos e o chat no assistente simulado.
- Próximos passos: versionar a Lei 14.133 (`npm run normas`), incluir a IN SEGES 65/2021 na base normativa, servidor MCP (stdio) reaproveitando `src/server`, cron diário de `/api/coleta`.
