# PreçoCerto

Pesquisa de preços para o ETP com dados oficiais do PNCP (Lei nº 14.133/2021, art. 23, §1º, II; IN SEGES nº 65/2021).

Projeto do hackathon Softplan.

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Turbopack) + React 19 + TypeScript
- Tailwind CSS v4 + componentes no padrão [shadcn/ui](https://ui.shadcn.com) (`components.json` já configurado)
- Radix UI e Lucide

## Rodando local

```bash
npm install
npm run dev
```

Abra http://localhost:3000.

Outros scripts: `npm run build`, `npm start`, `npm run lint`.

## Deploy

O projeto não precisa de configuração extra para a Vercel: importe o repositório em vercel.com/new e mantenha os padrões (framework Next.js, `npm run build`).

Fora da Vercel, qualquer host com Node 20+ serve: `npm run build && npm start`.

## Estrutura

```
src/
  app/                 rotas (/, /pesquisa) e estilos globais (design system em globals.css)
  components/ui/       componentes base (Button, Badge, Card, Accordion)
  components/landing/  seções da página inicial
  content/landing.ts   textos e dados ilustrativos da página inicial
  config/site.ts       nome, rota do protótipo e campos a preencher (time, caso)
  hooks/               hooks compartilhados
  lib/utils.ts         cn() e formatação em BRL
```

## Design system

- Paleta clara navy (`#0B1F3A`) + dourado (`#FFCD07`), definida como variáveis CSS em `src/app/globals.css`.
- Formas arredondadas: botões, campos, chips e badges em pílula (`rounded-full`); cards com raio grande.
- Fonte: Public Sans (via `next/font`).
- Animações respeitam `prefers-reduced-motion`.

Para adicionar componentes do shadcn: `npx shadcn@latest add <componente>` e ajuste o raio para `rounded-full` nos controles.

## Pendências de conteúdo

- `src/config/site.ts`: nomes do time e resumo do caso real.
- `/pesquisa`: placeholder; o protótipo (chat + dashboard) é a próxima etapa.
