# PreçoCerto

Pesquisa de preços para o ETP com dados oficiais do PNCP (Lei nº 14.133/2021, art. 23, §1º, II; IN SEGES nº 65/2021).

Projeto do hackathon Softplan.

## Estrutura

```
frontend/   Next.js 16: páginas, componentes, rotas /api e regra de negócio (src/core)
backend/    reservado (vazio por enquanto)
```

Dentro de `frontend/src`:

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
                     texto do ETP e mapa de preços (CSV), sempre por template
```

`src/core` não importa nada do Next: pode ser movido para `backend/` sem alterações quando houver um serviço próprio.

## Rodando local

Requer Node.js 20.9+ (os testes usam Node 22.18+).

```bash
cd frontend
npm install
npm run dev
```

Abra http://localhost:3000.

| Script (em `frontend/`) | O que faz                        |
| ----------------------- | -------------------------------- |
| `npm run dev`           | servidor de desenvolvimento      |
| `npm run build`         | build de produção                |
| `npm test`              | testes de `src/core` (node:test) |
| `npm run typecheck`     | TypeScript                       |
| `npm run lint`          | ESLint                           |
| `npm run format`        | Prettier                         |

## Deploy na Vercel

1. vercel.com/new → importar este repositório.
2. **Root Directory: `frontend`**.
3. Deploy.

As funções rodam em São Paulo (`gru1`, em `frontend/vercel.json`), perto do PNCP.

## Design system

- Paleta clara navy (`#0B1F3A`) + dourado (`#FFCD07`), em variáveis CSS (`frontend/src/app/globals.css`).
- Formas arredondadas: botões, campos, chips e badges em pílula (`rounded-full`); cards com raio grande.
- Fonte Public Sans (via `next/font`). Animações respeitam `prefers-reduced-motion`.

Para adicionar componentes do shadcn: `cd frontend && npx shadcn@latest add <componente>`.

## Pendências de conteúdo

- `frontend/src/config/site.ts`: nomes do time e resumo do caso real.
- `/pesquisa`: protótipo visual com dados ilustrativos (notebook, papel A4, pneu). Próximo passo: cliente do PNCP em `core/`, rota `/api/chat` (LLM com tools) e endpoint MCP, mantendo o contrato de ações de `lib/research/assistant.ts`.
