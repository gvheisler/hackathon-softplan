/**
 * Leitura de especificação de computadores a partir de texto livre.
 * O mesmo parser lê a consulta do usuário ("computador i3 16gb") e a descrição
 * dos itens no PNCP, para que a comparação seja feita sobre os mesmos campos.
 */

export type Categoria = "notebook" | "desktop" | "all_in_one" | "chromebook";

export type FamiliaCpu =
  | "i3"
  | "i5"
  | "i7"
  | "i9"
  | "ultra5"
  | "ultra7"
  | "ultra9"
  | "ryzen3"
  | "ryzen5"
  | "ryzen7"
  | "ryzen9"
  | "entrada"
  | "apple";

export type TipoArmazenamento = "ssd" | "hd" | "emmc";

export interface ComputerSpec {
  categoria: Categoria | null;
  cpu: FamiliaCpu | null;
  /** Modelo do processador, quando informado (ex.: `1235U`). */
  cpuModelo: string | null;
  geracao: number | null;
  ramGb: number | null;
  armazenamentoGb: number | null;
  armazenamentoTipo: TipoArmazenamento | null;
  telaPol: number | null;
}

export const LABEL_CATEGORIA: Record<Categoria, string> = {
  notebook: "Notebook",
  desktop: "Computador desktop",
  all_in_one: "Computador all-in-one",
  chromebook: "Chromebook",
};

const LABEL_CPU: Record<FamiliaCpu, string> = {
  i3: "Core i3",
  i5: "Core i5",
  i7: "Core i7",
  i9: "Core i9",
  ultra5: "Core Ultra 5",
  ultra7: "Core Ultra 7",
  ultra9: "Core Ultra 9",
  ryzen3: "Ryzen 3",
  ryzen5: "Ryzen 5",
  ryzen7: "Ryzen 7",
  ryzen9: "Ryzen 9",
  entrada: "processador de entrada (Celeron/Pentium/Athlon/N)",
  apple: "Apple M",
};

const ENTIDADES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  quot: '"',
  ordf: "ª",
  ordm: "º",
  deg: "º",
  rdquo: '"',
  ldquo: '"',
};

/** Minúsculas, sem acento, sem HTML e com espaços colapsados. */
export function normalizarTexto(texto: string): string {
  return String(texto ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&([a-z]+);/gi, (_, e: string) => ENTIDADES[e.toLowerCase()] ?? e.charAt(0))
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[“”″]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

// A ordem importa: "computador portátil" é notebook, não desktop.
const RX_CATEGORIA: Array<[Categoria, RegExp]> = [
  ["chromebook", /\bchromebooks?\b/],
  [
    "notebook",
    /\b(notebooks?|note books?|laptops?|ultrabooks?|ultra books?|netbooks?|(micro)?computador(es)? (tipo )?(portatil|portateis|notebook)|estacao de trabalho portatil|workstation portatil|2 em 1)\b/,
  ],
  ["all_in_one", /\b(all[ -]?in[ -]?one|tudo em um|aio)\b/],
  [
    "desktop",
    /\b(desktops?|micro ?computador(es)?|computador(es)?|estacao(oes)? de trabalho|workstation|mini ?pc)\b/,
  ],
];

export function detectarCategoria(textoNormalizado: string): Categoria | null {
  for (const [categoria, rx] of RX_CATEGORIA) if (rx.test(textoNormalizado)) return categoria;
  return null;
}

/** Posição da primeira palavra de categoria no texto (para separar item de acessório). */
export function posicaoCategoria(textoNormalizado: string): number {
  let min = -1;
  for (const [, rx] of RX_CATEGORIA) {
    const i = textoNormalizado.search(rx);
    if (i >= 0 && (min < 0 || i < min)) min = i;
  }
  return min;
}

function geracaoDoModelo(modelo: string): number | null {
  const digitos = modelo.match(/^\d+/)?.[0] ?? "";
  if (digitos.length === 5) return Number(digitos.slice(0, 2));
  // Mobile 10ª+ geração usa 4 dígitos começando por 1 (1135G7 = 11ª, 1235U = 12ª).
  if (digitos.length === 4)
    return digitos[0] === "1" ? Number(digitos.slice(0, 2)) : Number(digitos[0]);
  return null;
}

function lerCpu(d: string): Pick<ComputerSpec, "cpu" | "cpuModelo" | "geracao"> {
  let m: RegExpMatchArray | null;
  let cpu: FamiliaCpu | null = null;
  let cpuModelo: string | null = null;
  let geracao: number | null = null;

  if ((m = d.match(/core\s*(?:tm\s*)?ultra\s*([579])(?:[\s-]*(\d{3}[a-z]{0,2}))?/))) {
    cpu = `ultra${m[1]}` as FamiliaCpu;
    cpuModelo = m[2] ?? null;
  } else if (
    (m = d.match(/\b(?:core\s*(?:tm\s*)?)?i\s?([3579])(?:[\s-]+|(?=\d))(\d{4,5}[a-z]{0,2}\d?)\b/))
  ) {
    cpu = `i${m[1]}` as FamiliaCpu;
    cpuModelo = m[2].toUpperCase();
    geracao = geracaoDoModelo(m[2]);
  } else if ((m = d.match(/\b(?:core\s*(?:tm\s*)?)?i\s?([3579])\b/))) {
    cpu = `i${m[1]}` as FamiliaCpu;
  } else if ((m = d.match(/\bryzen\s*(?:tm\s*)?([3579])(?:\s*(?:pro\s*)?(\d{4}[a-z]{0,2}))?/))) {
    cpu = `ryzen${m[1]}` as FamiliaCpu;
    cpuModelo = m[2]?.toUpperCase() ?? null;
    geracao = m[2] ? Number(m[2][0]) : null;
  } else if (/\b(celeron|pentium|athlon|intel (processor )?n\d{2,3}|mediatek)\b/.test(d)) {
    cpu = "entrada";
  } else if (/\bapple m[1-4]\b|\bchip m[1-4]\b/.test(d)) {
    cpu = "apple";
  }

  if ((m = d.match(/\b(\d{1,2})\s*(?:a|o|ª|º)?\s*gera(?:cao|coes)\b/))) geracao = Number(m[1]);
  if (geracao !== null && (geracao < 2 || geracao > 20)) geracao = null;
  return { cpu, cpuModelo, geracao };
}

const RAM_TIPICA = new Set([4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128]);
const RX_CTX_ARMAZ = /\b(ssd|nvme|m\.?2|hd|hdd|armazenamento|disco|emmc|sata|rigido|solido|pcie)\b/;
const RX_CTX_RAM = /\b(ram|ddr\d?x?|lpddr\d?x?|memoria|sodimm|dimm)\b/;
const RX_CTX_VIDEO = /\b(gddr\d?|vram|video|grafic[ao]|gpu|placa de video|dedicada|cache)\b/;

/** Arredonda capacidades comerciais para o valor nominal (240→256, 480/500→512, 1000→1024). */
export function capacidadeNominal(gb: number): number | null {
  const nominais = [32, 64, 128, 256, 512, 1024, 2048, 4096];
  for (const n of nominais) if (Math.abs(gb - n) / n <= 0.1) return n;
  return null;
}

function lerMemorias(
  d: string,
): Pick<ComputerSpec, "ramGb" | "armazenamentoGb" | "armazenamentoTipo"> {
  let ramGb: number | null = null;
  let armazenamentoGb: number | null = null;
  // "256 ssd" sem unidade também vale como armazenamento.
  const rx = /(\d{1,4}(?:[.,]\d)?)\s*(gb|g|tb|t\b|(?=\s?(?:ssd|hd|hdd|nvme|emmc)\b))/g;
  for (const m of d.matchAll(rx)) {
    const i = m.index ?? 0;
    const valor = Number(m[1].replace(",", ".")) * (m[2].startsWith("t") ? 1024 : 1);
    if (!m[2] && valor < 120) continue;
    const depois = d.slice(i + m[0].length, i + m[0].length + 28);
    const antes = d.slice(Math.max(0, i - 28), i);
    // O contexto termina no próximo número/separador: "8gb 256 ssd" não faz o 8 virar SSD.
    const ctxDepois = depois.split(/[,;]|\d/)[0];
    const ctxAntes = antes.split(/[,;]|\d/).pop() ?? "";
    if (RX_CTX_VIDEO.test(ctxDepois) || RX_CTX_VIDEO.test(ctxAntes.slice(-14))) continue;

    // Contexto mais próximo vence: "16gb ddr4" e "ssd 512gb" são inequívocos.
    const armazDepois = RX_CTX_ARMAZ.test(ctxDepois);
    const ramDepois = RX_CTX_RAM.test(ctxDepois);
    const armazAntes = RX_CTX_ARMAZ.test(ctxAntes);
    const ramAntes = RX_CTX_RAM.test(ctxAntes);
    let tipo: "ram" | "armaz" | null = null;
    if (ramDepois && !armazDepois) tipo = "ram";
    else if (armazDepois && !ramDepois) tipo = "armaz";
    else if (ramDepois && armazDepois)
      tipo = ctxDepois.search(RX_CTX_RAM) < ctxDepois.search(RX_CTX_ARMAZ) ? "ram" : "armaz";
    else if (ramAntes && !armazAntes) tipo = "ram";
    else if (armazAntes && !ramAntes) tipo = "armaz";
    else if (ramAntes && armazAntes)
      tipo =
        ctxAntes.lastIndexOf(ctxAntes.match(RX_CTX_RAM)![0]) >
        ctxAntes.lastIndexOf(ctxAntes.match(RX_CTX_ARMAZ)![0])
          ? "ram"
          : "armaz";
    // Sem contexto: pela magnitude ("i3 16gb 256gb").
    else if (valor >= 120) tipo = "armaz";
    else tipo = RAM_TIPICA.has(valor) ? "ram" : null;

    // "16gb ssd 512" na consulta: 16 GB de SSD não existe em computador; é RAM.
    if (tipo === "armaz" && valor < 32 && !/emmc/.test(ctxDepois)) tipo = "ram";
    if (tipo === "ram" && ramGb === null && RAM_TIPICA.has(valor)) ramGb = valor;
    else if (tipo === "armaz" && armazenamentoGb === null)
      armazenamentoGb = capacidadeNominal(valor);
  }

  // "ssd 512" / "ssd de 1tb" sem unidade depois da palavra-chave.
  if (armazenamentoGb === null) {
    const k = d.match(
      /\b(?:ssd|nvme|hd|hdd|armazenamento)\s*(?:de\s*)?(\d{3,4})\b(?!\s*(?:gb|g|tb|t|mb|mhz|ghz)\b)/,
    );
    if (k) armazenamentoGb = capacidadeNominal(Number(k[1]));
  }

  // Padrão CATMAT ("memória ram: 16, armazenamento ssd: 512"): só valor exato; faixa ("superior a 8", "480 a 1.000") fica sem valor.
  let m: RegExpMatchArray | null;
  if (
    ramGb === null &&
    (m = d.match(/memoria ram: (\d{1,3})(?:\s*gb)?\s*(?:,|$)/)) &&
    RAM_TIPICA.has(Number(m[1]))
  )
    ramGb = Number(m[1]);
  if (armazenamentoGb === null && (m = d.match(/armazenamento ssd: (\d{3,4})(?:\s*gb)?\s*(?:,|$)/)))
    armazenamentoGb = capacidadeNominal(Number(m[1]));

  let armazenamentoTipo: TipoArmazenamento | null = null;
  if (/\b(ssd|nvme|solido|m\.?2)\b(?!: sem)/.test(d)) armazenamentoTipo = "ssd";
  else if (/\bemmc\b/.test(d)) armazenamentoTipo = "emmc";
  else if (/\b(hd|hdd|disco rigido)\b/.test(d)) armazenamentoTipo = "hd";
  return { ramGb, armazenamentoGb, armazenamentoTipo };
}

function lerTela(d: string): number | null {
  const m = d.match(/\b(1[0-9]|2[0-9]|3[0-4])(?:[.,](\d))?\s*(?:"|''|pol\b|polegadas)/);
  return m ? Number(`${m[1]}.${m[2] ?? 0}`) : null;
}

export function parseSpec(texto: string): ComputerSpec {
  const d = normalizarTexto(texto);
  return {
    categoria: detectarCategoria(d),
    ...lerCpu(d),
    ...lerMemorias(d),
    telaPol: lerTela(d),
  };
}

/** Texto curto e legível da especificação: "Notebook Core i5 12ª geração, 16 GB de RAM, SSD de 512 GB". */
export function descreverSpec(spec: ComputerSpec): string {
  const partes: string[] = [];
  let base = spec.categoria ? LABEL_CATEGORIA[spec.categoria] : "Computador";
  if (spec.cpu) base += ` ${LABEL_CPU[spec.cpu]}`;
  if (spec.geracao) base += ` ${spec.geracao}ª geração`;
  partes.push(base);
  if (spec.ramGb) partes.push(`${spec.ramGb} GB de RAM`);
  if (spec.armazenamentoGb) {
    const cap =
      spec.armazenamentoGb >= 1024
        ? `${spec.armazenamentoGb / 1024} TB`
        : `${spec.armazenamentoGb} GB`;
    const tipo = spec.armazenamentoTipo ? spec.armazenamentoTipo.toUpperCase() : "armazenamento";
    partes.push(`${tipo} de ${cap}`);
  }
  if (spec.telaPol) partes.push(`tela de ${String(spec.telaPol).replace(".", ",")}"`);
  return partes.join(", ");
}

export function labelCpu(cpu: FamiliaCpu): string {
  return LABEL_CPU[cpu];
}
