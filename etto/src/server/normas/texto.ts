/**
 * Texto das normas → trechos citáveis (artigo, ou página + item no caso de edital).
 * Puro: sem fs nem rede, para testar com strings.
 */

export interface FonteNorma {
  /** Identificador estável usado pela tool (ex.: "lei_14133"). */
  id: string;
  arquivo: string;
  /** Nome para citação: "Lei 14.133/2021". */
  fonte: string;
  tipo: "lei" | "decreto" | "edital" | "documento";
  url: string | null;
}

export interface Trecho {
  fonteId: string;
  fonte: string;
  tipo: FonteNorma["tipo"];
  /** "art. 23", "art. 23 (parte 2)", "p. 12, item 9.1" */
  referencia: string;
  /** Número do artigo, quando o trecho é um artigo. */
  artigo: number | null;
  url: string | null;
  texto: string;
}

const TAMANHO_TRECHO = 1400;
const ESPACOS = new RegExp("[ \\t\\u00a0]+", "g");

/** HTML do Planalto → texto. Texto riscado (<strike>) é dispositivo revogado e sai. */
export function htmlParaTexto(h: string): string {
  const semTags = h
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<strike[^>]*>[\s\S]*?<\/strike>/gi, " ")
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return desescapar(semTags)
    .replace(ESPACOS, " ")
    .replace(/\n\s*\n+/g, "\n");
}

function desescapar(s: string): string {
  const nomes: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    ordm: "º",
    ordf: "ª",
    sect: "§",
    ccedil: "ç",
    Ccedil: "Ç",
    atilde: "ã",
    Atilde: "Ã",
    otilde: "õ",
    Otilde: "Õ",
    aacute: "á",
    Aacute: "Á",
    eacute: "é",
    Eacute: "É",
    iacute: "í",
    Iacute: "Í",
    oacute: "ó",
    Oacute: "Ó",
    uacute: "ú",
    Uacute: "Ú",
    acirc: "â",
    Acirc: "Â",
    ecirc: "ê",
    Ecirc: "Ê",
    ocirc: "ô",
    Ocirc: "Ô",
    agrave: "à",
    Agrave: "À",
    uuml: "ü",
    ndash: "–",
    mdash: "—",
    ldquo: "“",
    rdquo: "”",
    lsquo: "‘",
    rsquo: "’",
    deg: "°",
  };
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n: string) => nomes[n] ?? m);
}

/** Divide um texto longo em pedaços, quebrando em fim de linha. */
export function partir(texto: string, tamanho = TAMANHO_TRECHO): string[] {
  const pedacos: string[] = [];
  let atual = "";
  for (const linha of texto.split("\n")) {
    if (atual.length + linha.length > tamanho && atual.trim()) {
      pedacos.push(atual.trim());
      atual = "";
    }
    atual += linha + "\n";
  }
  if (atual.trim()) pedacos.push(atual.trim());
  return pedacos;
}

const chaveLinha = (l: string) => l.trim().replace(/\d+/g, "#").replace(/\s+/g, " ");

const INVISIVEIS = new RegExp("[\\u200b\\u200c\\u200d\\ufeff]", "g");
/** Linhas do topo e do fim de cada página que podem ser cabeçalho/rodapé. */
const MARGEM = 6;

/**
 * Limpa o texto extraído de PDF: tira caracteres invisíveis e o cabeçalho/rodapé
 * (linha no topo ou no fim da página que se repete, a menos dos números, em boa parte das páginas).
 * Devolve as páginas (separadas por \f na extração).
 */
export function limparPaginas(bruto: string): string[] {
  const paginas = bruto
    .replace(INVISIVEIS, "")
    .split("\f")
    .map((p) =>
      p
        .split("\n")
        .map((l) => l.replace(ESPACOS, " ").trim())
        .filter(Boolean),
    );
  const margem = (ls: string[]) => [...ls.slice(0, MARGEM), ...ls.slice(-MARGEM)];
  const repeticoes = new Map<string, number>();
  for (const ls of paginas)
    for (const k of new Set(margem(ls).map(chaveLinha)))
      repeticoes.set(k, (repeticoes.get(k) ?? 0) + 1);
  const limite = Math.max(3, paginas.length * 0.3);
  const repetida = (l: string) => (repeticoes.get(chaveLinha(l)) ?? 0) >= limite;
  return paginas.map((ls) =>
    ls.filter((l, i) => !((i < MARGEM || i >= ls.length - MARGEM) && repetida(l))).join("\n"),
  );
}

const INICIO_ARTIGO = /^Art\. ?(\d+)(?:[º°o]|\b)/;

/** Trechos por artigo (lei, decreto). Texto antes do art. 1º (ementa/preâmbulo) é ignorado. */
function porArtigo(fonte: FonteNorma, paginas: string[]): Trecho[] {
  const linhas: { texto: string; pagina: number }[] = [];
  paginas.forEach((p, i) =>
    p.split("\n").forEach((texto) => linhas.push({ texto, pagina: i + 1 })),
  );

  const artigos: { numero: number; linhas: string[] }[] = [];
  for (const { texto } of linhas) {
    const m = INICIO_ARTIGO.exec(texto);
    // Só abre artigo novo em sequência (ignora "Art. 75 da Lei..." citado no começo de linha).
    const numero = m ? Number(m[1]) : NaN;
    const anterior = artigos.at(-1)?.numero ?? 0;
    if (m && numero >= anterior && numero <= anterior + 5)
      artigos.push({ numero, linhas: [texto] });
    else artigos.at(-1)?.linhas.push(texto);
  }

  return artigos.flatMap(({ numero, linhas: ls }) =>
    partir(ls.join("\n")).map((texto, i) => ({
      fonteId: fonte.id,
      fonte: fonte.fonte,
      tipo: fonte.tipo,
      referencia: `art. ${numero}` + (i ? ` (parte ${i + 1})` : ""),
      artigo: numero,
      url: fonte.url && fonte.tipo === "lei" ? `${fonte.url}#art${numero}` : fonte.url,
      texto,
    })),
  );
}

const ITEM = /^(\d{1,2}(?:\.\d{1,2}){1,3})\.?\s/m;
const ANEXO = /^ANEXO\s+([IVX]+)\b.*$/m;

/** Trechos por página (edital, manuais): referência "p. N, item X.Y" e anexo, quando houver. */
function porPagina(fonte: FonteNorma, paginas: string[]): Trecho[] {
  const out: Trecho[] = [];
  let anexo = "";
  paginas.forEach((pagina, i) => {
    // O anexo vale a partir da página em que o título aparece.
    const a = ANEXO.exec(pagina);
    if (a) anexo = a[1];
    for (const texto of partir(pagina)) {
      if (texto.length < 80) continue;
      const item = ITEM.exec(texto)?.[1];
      out.push({
        fonteId: fonte.id,
        fonte: fonte.fonte,
        tipo: fonte.tipo,
        referencia:
          `p. ${i + 1}` + (anexo ? `, anexo ${anexo}` : "") + (item ? `, item ${item}` : ""),
        artigo: null,
        url: fonte.url,
        texto,
      });
    }
  });
  return out;
}

export function trechosDeDocumento(fonte: FonteNorma, bruto: string): Trecho[] {
  const paginas = limparPaginas(bruto);
  const artigos = paginas
    .join("\n")
    .split("\n")
    .filter((l) => INICIO_ARTIGO.test(l)).length;
  return fonte.tipo !== "edital" && artigos >= 5
    ? porArtigo(fonte, paginas)
    : porPagina(fonte, paginas);
}
