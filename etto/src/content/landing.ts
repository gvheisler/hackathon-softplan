/**
 * Textos e dados da página inicial.
 * Os valores da demonstração são ilustrativos e usam órgãos genéricos.
 */

export const heroChecks = [
  "Fonte oficial: PNCP",
  "Lei nº 14.133/2021, art. 23",
  "IN SEGES nº 65/2021",
] as const;

export const demoQuery = "Notebook Core i7, 16 GB de RAM, SSD de 512 GB";

export type DemoRow = { orgao: string; data: string; valor: number; destoante?: boolean };

export const demoRows: DemoRow[] = [
  { orgao: "Prefeitura Municipal A · SC", data: "14/10/2026", valor: 5890 },
  { orgao: "Prefeitura Municipal B · PR", data: "02/10/2026", valor: 6120 },
  { orgao: "Prefeitura Municipal C · RS", data: "21/09/2026", valor: 5750 },
  { orgao: "Prefeitura Municipal D · PR", data: "12/09/2026", valor: 12900, destoante: true },
  { orgao: "Prefeitura Municipal E · SC", data: "30/08/2026", valor: 5980 },
  { orgao: "Prefeitura Municipal F · RS", data: "03/07/2026", valor: 6050 },
];

export const comparison = {
  before: [
    "Consulta manual, edital por edital",
    "Comparação visual de descrições e unidades",
    "Cálculo em planilha, sem critério documentado",
    "Fontes reunidas e anexadas manualmente",
  ],
  after: [
    "Busca pela descrição do item, em linguagem simples",
    "Verificação automática de equivalência entre itens",
    "Mediana e exclusões com critério documentado",
    "Mapa de preços e texto do ETP com fontes citadas",
  ],
} as const;

export const steps = [
  {
    title: "Descrição do item",
    description:
      "O servidor descreve o item em linguagem simples e, se desejar, filtra por região e período.",
  },
  {
    title: "Consulta ao PNCP",
    description:
      "O sistema localiza contratações concluídas de outros órgãos e verifica a equivalência de cada item.",
  },
  {
    title: "Análise dos preços",
    description:
      "São calculados o menor valor, a mediana e o maior valor. Valores destoantes são desconsiderados por critério documentado.",
  },
  {
    title: "Texto do ETP",
    description:
      "O sistema prepara a seção de estimativa do valor e o mapa de preços, com as fontes citadas.",
  },
] as const;

export const stepSources = [
  { orgao: "Prefeitura Municipal A · SC", detalhe: "Pregão eletrônico · homologado em 10/2026" },
  { orgao: "Prefeitura Municipal B · PR", detalhe: "Pregão eletrônico · homologado em 10/2026" },
  { orgao: "Prefeitura Municipal C · RS", detalhe: "Ata de registro de preços · 09/2026" },
  { orgao: "Prefeitura Municipal E · SC", detalhe: "Pregão eletrônico · homologado em 08/2026" },
] as const;

/** [posição em %, deslocamento vertical em px, destoante?] */
export const stepDots: Array<[number, number, boolean]> = [
  [30, 30, false],
  [32, 52, false],
  [35, 38, false],
  [37, 60, false],
  [40, 44, false],
  [4, 46, true],
  [93, 36, true],
];

export const legalBasis = [
  {
    icon: "book",
    title: "Lei nº 14.133/2021, art. 23",
    description:
      "Contratações similares do último ano como parâmetro de preço. O filtro de 12 meses é aplicado por padrão.",
  },
  {
    icon: "check",
    title: "IN SEGES nº 65/2021",
    description:
      "Mínimo de três preços, método de cálculo definido e análise crítica dos valores destoantes.",
  },
  {
    icon: "shield",
    title: "Somente preço homologado",
    description:
      "Considera o valor efetivamente contratado, com fornecedor e data, e não o valor estimado do edital.",
  },
  {
    icon: "file",
    title: "Exclusões justificadas",
    description:
      "Todo preço desconsiderado, pela regra ou pelo servidor, é registrado com o motivo no mapa de preços.",
  },
] as const;

export const audience = [
  { label: "Quem utiliza", text: "O servidor de compras responsável pela elaboração do ETP." },
  {
    label: "Quem contrata",
    text: "A prefeitura, como módulo integrado às plataformas de gestão que já utiliza.",
  },
  {
    label: "Benefício",
    text: "Menos tempo de pesquisa, menos processos devolvidos e menor risco de apontamentos.",
  },
  {
    label: "Validação",
    text: "Piloto com o eGov de Florianópolis, medindo o tempo de pesquisa e a taxa de devolução.",
  },
] as const;

export const faq = [
  {
    question: "De onde vêm os dados?",
    answer:
      "Do Portal Nacional de Contratações Públicas (PNCP), fonte oficial em que os órgãos publicam suas contratações. Cada preço exibido tem link para a compra original.",
  },
  {
    question: "A inteligência artificial pode inventar valores?",
    answer:
      "Não. Todos os valores são calculados pelo sistema a partir dos dados do PNCP. A inteligência artificial apenas redige o texto, que é conferido automaticamente: cada valor e cada fonte citados precisam constar da pesquisa.",
  },
  {
    question: "O resultado substitui a análise do servidor?",
    answer:
      "Não. O sistema organiza as fontes e sugere o cálculo. O servidor pode incluir ou excluir preços, e cada decisão fica registrada com a justificativa.",
  },
  {
    question: "O que acontece quando há poucos preços?",
    answer:
      "O sistema avisa quando há menos de três preços válidos, conforme a IN SEGES nº 65/2021, para que o servidor complemente a pesquisa com outras fontes.",
  },
] as const;

/** Caso real que motivou o projeto (dados dos slides 1 a 3 do deck). */
export const problema = {
  eyebrow: "O problema",
  titulo: "Preço de referência, justificado à mão",
  descricao:
    "No Pregão 459/2026, a Prefeitura de Florianópolis estimou R$ 21,3 milhões em computadores e notebooks. O preço de referência precisa se sustentar, mas o caminho até ele ainda é manual.",
  pontos: [
    {
      icon: "regra",
      titulo: "A regra",
      texto:
        "O ETP precisa mostrar que o preço de referência é compatível com o mercado (art. 23 da Lei 14.133/2021).",
    },
    {
      icon: "processo",
      titulo: "O processo",
      texto:
        "Pesquisa manual, demorada e sem um jeito fácil de comparar com o que outros órgãos pagaram.",
    },
    {
      icon: "atalho",
      titulo: "O atalho",
      texto:
        "Sem regra de uso de IA, o servidor recorre a ferramentas genéricas, que não conhecem a prefeitura nem os preços reais.",
    },
  ],
  caso: {
    titulo: "Um notebook, três preços",
    spec: "i5 13ª geração · 16 GB · SSD 512 GB · 158 unidades",
    barras: [
      { rotulo: "Referência do edital (Pregão 459/2026)", valor: 6767.71, destaque: true },
      { rotulo: "Mediana de 6 compras recentes no PNCP", valor: 4250, destaque: false },
      {
        rotulo: "Prefeitura de Dolcinópolis (SP), mesma configuração",
        valor: 4110,
        destaque: false,
      },
    ],
    diferenca: "R$ 398 mil",
    diferencaTexto: "de diferença para a mediana do PNCP nas 158 unidades do edital.",
  },
  numeros: [
    { valor: "R$ 21,3 mi", texto: "estimados no Pregão 459/2026 de Florianópolis" },
    { valor: "R$ 2.517,71", texto: "acima da mediana do PNCP, por notebook" },
    {
      valor: "5.570",
      texto: "municípios compram sob a Lei 14.133/2021, com a mesma exigência de pesquisa",
    },
  ],
} as const;
