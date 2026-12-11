import type { PriceSource } from "@/core";

/**
 * Dados ilustrativos para o protótipo visual.
 * Órgãos e fornecedores genéricos; serão substituídos pela consulta real ao PNCP.
 */
export interface ResearchDataset {
  id: string;
  /** Termos que fazem uma descrição cair neste conjunto. */
  keywords: string[];
  /** Nome canônico exibido no título da pesquisa. */
  titulo: string;
  sinonimos: string[];
  unidade: string;
  /** Contratações com resultado encontradas antes do filtro de equivalência. */
  contratacoesEncontradas: number;
  fontes: PriceSource[];
}

const PNCP = "https://pncp.gov.br/app/editais";

function fontes(
  rows: Array<
    [letra: string, uf: string, descricao: string, unidade: string, data: string, valor: number]
  >,
): PriceSource[] {
  return rows.map(([letra, uf, descricao, unidade, data, valor]) => ({
    id: letra.toLowerCase(),
    orgao: `Prefeitura Municipal ${letra}`,
    uf,
    fornecedor: `Fornecedor ${letra} Ltda`,
    descricao,
    unidade,
    dataHomologacao: data,
    valorUnitario: valor,
    url: PNCP,
  }));
}

export const datasets: ResearchDataset[] = [
  {
    id: "notebook",
    keywords: [
      "notebook",
      "laptop",
      "computador portátil",
      "computador portatil",
      "microcomputador portátil",
    ],
    titulo: "Notebook Core i7, 16 GB de RAM, SSD de 512 GB",
    sinonimos: ["notebook", "computador portátil", "microcomputador portátil"],
    unidade: "UN",
    contratacoesEncontradas: 18,
    fontes: fontes([
      ["A", "SC", 'Notebook Core i7, 16 GB RAM, SSD 512 GB, tela 15,6"', "UN", "2026-10-14", 5890],
      [
        "B",
        "PR",
        "Computador portátil i7 13ª geração, 16 GB, SSD 512 GB",
        "UN",
        "2026-10-02",
        6120,
      ],
      ["C", "RS", "Notebook i7, 16 GB DDR4, SSD 512 GB, Windows 11 Pro", "UN", "2026-09-21", 5750],
      ["D", "SP", "Microcomputador portátil Core i7, 16 GB, SSD 512 GB", "UN", "2026-09-15", 6400],
      ["E", "SC", 'Notebook i7, 16 GB, SSD 512 GB, tela 15"', "UN", "2026-08-30", 5980],
      ["F", "MG", "Notebook processador i7, 16 GB, SSD NVMe 512 GB", "UN", "2026-08-12", 6250],
      [
        "G",
        "PR",
        "Notebook i7, 16 GB, SSD 512 GB, garantia on-site de 60 meses",
        "UN",
        "2026-08-05",
        12900,
      ],
      ["H", "GO", "Notebook Core i7, 16 GB, SSD 512 GB", "UN", "2026-07-19", 2390],
      ["I", "RS", 'Notebook i7, 16 GB, SSD 512 GB, tela 14"', "UN", "2026-07-03", 6050],
      ["J", "BA", "Kit notebook i7 16 GB com mouse e mochila", "KIT", "2026-06-28", 6890],
    ]),
  },
  {
    id: "papel",
    keywords: ["papel", "sulfite", "a4", "resma"],
    titulo: "Papel A4 75 g/m², resma com 500 folhas",
    sinonimos: ["papel A4", "papel sulfite", "resma de papel"],
    unidade: "RESMA",
    contratacoesEncontradas: 41,
    fontes: fontes([
      [
        "A",
        "SC",
        "Papel sulfite A4 75 g/m², branco, resma 500 folhas",
        "RESMA",
        "2026-11-03",
        24.9,
      ],
      ["B", "RS", "Papel A4 75 g/m², pacote com 500 folhas", "RESMA", "2026-10-22", 26.4],
      ["C", "PR", "Papel A4 branco 75 g/m², resma", "RESMA", "2026-10-09", 23.8],
      ["D", "SP", "Papel sulfite A4 75 g/m², resma 500 folhas", "RESMA", "2026-09-30", 27.1],
      ["E", "MG", "Papel A4 75 g/m², alta alvura, resma", "RESMA", "2026-09-12", 25.5],
      ["F", "SC", "Papel A4 75 g/m², certificado FSC, resma", "RESMA", "2026-08-25", 58.0],
      ["G", "GO", "Papel sulfite A4, caixa com 10 resmas", "CX", "2026-08-14", 239.0],
      ["H", "PE", "Papel A4 75 g/m², resma 500 folhas", "RESMA", "2026-07-30", 24.2],
    ]),
  },
  {
    id: "pneu",
    keywords: ["pneu", "aro 15", "ambulância", "ambulancia"],
    titulo: "Pneu 205/70 R15C para ambulância",
    sinonimos: ["pneu 205/70 R15C", "pneu aro 15 carga", "pneu para van"],
    unidade: "UN",
    contratacoesEncontradas: 12,
    fontes: fontes([
      ["A", "PR", "Pneu 205/70 R15C, 8 lonas, novo", "UN", "2026-10-28", 612],
      ["B", "SC", "Pneu aro 15 205/70 R15C, carga", "UN", "2026-10-07", 649],
      ["C", "RS", "Pneu 205/70 R15C, certificado Inmetro", "UN", "2026-09-18", 588],
      ["D", "SP", "Pneu 205/70 R15C para van/ambulância", "UN", "2026-08-29", 675],
      ["E", "MG", "Pneu 205/70 R15C, com montagem e balanceamento", "UN", "2026-08-02", 1390],
      ["F", "BA", "Jogo com 4 pneus 205/70 R15C", "JOGO", "2026-07-11", 2480],
      ["G", "SC", "Pneu 205/70 R15C, 8 lonas", "UN", "2026-06-24", 631],
    ]),
  },
];

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function findDataset(query: string): ResearchDataset | null {
  const q = normalize(query);
  return datasets.find((d) => d.keywords.some((k) => q.includes(normalize(k)))) ?? null;
}

export const SUGGESTIONS = [
  {
    label: "Notebook Core i7, 16 GB, SSD 512 GB",
    query: "Notebook Core i7, 16 GB de RAM, SSD de 512 GB",
  },
  { label: "Papel A4 75 g/m², resma", query: "Papel A4 75 g/m², resma com 500 folhas" },
  { label: "Pneu aro 15 para ambulância", query: "Pneu aro 15 para ambulância" },
];

export const REGIONS: Record<string, { nome: string; ufs: string[] }> = {
  sul: { nome: "Sul", ufs: ["PR", "SC", "RS"] },
  sudeste: { nome: "Sudeste", ufs: ["SP", "RJ", "MG", "ES"] },
  nordeste: { nome: "Nordeste", ufs: ["BA", "SE", "AL", "PE", "PB", "RN", "CE", "PI", "MA"] },
  "centro-oeste": { nome: "Centro-Oeste", ufs: ["GO", "MT", "MS", "DF"] },
  norte: { nome: "Norte", ufs: ["AM", "PA", "AC", "RO", "RR", "AP", "TO"] },
};
