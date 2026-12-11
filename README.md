# PreçoCerto

Pesquisa de preços para o ETP com dados oficiais do PNCP (Lei nº 14.133/2021, art. 23, §1º, II; IN SEGES nº 65/2021).

Projeto do hackathon Softplan.

## Estrutura

Monorepo com npm workspaces. Um único deploy: o "backend" HTTP são as rotas `/api/*` do Next, e a regra de negócio fica isolada em `packages/core`, sem dependência de framework (o chat e o MCP usam o mesmo código).

```
apps/
  web/                 Next.js: páginas, componentes e rotas /api (deploy na Vercel)
    src/app/             rotas (/, /pesquisa) e design system (globals.css)
    src/components/ui/   componentes base no padrão shadcn (Button, Badge, Card, Accordion)
    src/components/landing/  seções da página inicial
    src/content/         textos e dados ilustrativos
    src/config/site.ts   nome, rota do protótipo e campos a preencher (time, caso)
packages/
  core/                regra de negócio em TypeScript puro
    src/stats.ts         mediana, quartis (método do Excel), cerca de Tukey
    src/analysis.ts      critérios da pesquisa: exclusões com motivo, resumo, mínimo de 3 preços
```

## Rodando local

Requer Node.js 20.9+.

```bash
npm install
npm run dev
```

Abra http://localhost:3000. Rode os comandos na raiz do repositório.

| Script              | O que faz                                 |
| ------------------- | ----------------------------------------- |
| `npm run dev`       | servidor de desenvolvimento do `apps/web` |
| `npm run build`     | build de produção                         |
| `npm test`          | testes do `packages/core` (`node --test`) |
| `npm run typecheck` | TypeScript em todos os pacotes            |
| `npm run lint`      | ESLint do `apps/web`                      |
| `npm run format`    | Prettier                                  |

## Deploy na Vercel

1. vercel.com/new → importar este repositório.
2. **Root Directory: `apps/web`** (a Vercel detecta o Next e instala o workspace a partir da raiz).
3. Deploy.

As funções rodam em São Paulo (`gru1`, em `apps/web/vercel.json`), perto do PNCP.

## Design system

- Paleta clara navy (`#0B1F3A`) + dourado (`#FFCD07`), em variáveis CSS (`apps/web/src/app/globals.css`).
- Formas arredondadas: botões, campos, chips e badges em pílula (`rounded-full`); cards com raio grande.
- Fonte Public Sans (via `next/font`). Animações respeitam `prefers-reduced-motion`.

Para adicionar componentes do shadcn, rode dentro de `apps/web`: `npx shadcn@latest add <componente>`.

## Pendências de conteúdo

- `apps/web/src/config/site.ts`: nomes do time e resumo do caso real.
- `/pesquisa`: placeholder; o protótipo (chat + dashboard) é a próxima etapa.
