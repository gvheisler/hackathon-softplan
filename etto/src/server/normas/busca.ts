import type { Trecho } from "./texto.ts";

/** Busca BM25 sobre os trechos das normas (sem dependência, tudo em memória). */

const STOP = new Set(
  (
    "a o as os de da do das dos e em no na nos nas um uma uns umas para por com que se ser ou ao aos " +
    "como mais menos sobre quando qual quais quem pode posso preciso devo deve isso este esta esse essa " +
    "ja nao sim seu sua pelo pela art lei artigo"
  ).split(" "),
);

export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function tokens(s: string): string[] {
  return (normalizar(s).match(/[a-z0-9]+/g) ?? [])
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map((t) => (t.endsWith("s") && t.length > 4 ? t.slice(0, -1) : t));
}

/** "art. 23", "artigo 75", "art 5º" → número do artigo citado na pergunta. */
export function artigoCitado(q: string): number | null {
  const m = /\bart(?:igo|\.)?\s*(\d+)/i.exec(q);
  return m ? Number(m[1]) : null;
}

export interface Resultado extends Trecho {
  /** 0–100, relativo ao melhor trecho da busca. */
  relevancia: number;
}

const K1 = 1.2;
const B = 0.75;

export class IndiceNormas {
  readonly trechos: Trecho[];
  private tf: Map<string, number>[] = [];
  private tam: number[] = [];
  private df = new Map<string, number>();
  private media: number;

  constructor(trechos: Trecho[]) {
    this.trechos = trechos;
    for (const t of trechos) {
      const tk = tokens(`${t.fonte} ${t.referencia} ${t.texto}`);
      const f = new Map<string, number>();
      for (const w of tk) f.set(w, (f.get(w) ?? 0) + 1);
      this.tf.push(f);
      this.tam.push(tk.length);
      for (const w of f.keys()) this.df.set(w, (this.df.get(w) ?? 0) + 1);
    }
    this.media = this.tam.reduce((a, b) => a + b, 0) / Math.max(1, this.tam.length);
  }

  buscar(q: string, opcoes: { k?: number; fonteId?: string } = {}): Resultado[] {
    const { k = 6, fonteId } = opcoes;
    const termos = new Set(tokens(q));
    const artigo = artigoCitado(q);
    const n = this.trechos.length;
    const res: [number, number][] = [];
    this.tf.forEach((f, i) => {
      const t = this.trechos[i];
      if (fonteId && t.fonteId !== fonteId) return;
      let s = 0;
      for (const w of termos) {
        const c = f.get(w);
        if (!c) continue;
        const df = this.df.get(w)!;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        s += (idf * c * (K1 + 1)) / (c + K1 * (1 - B + (B * this.tam[i]) / this.media));
      }
      // Pergunta cita o artigo: ele vem primeiro.
      if (artigo !== null && t.artigo === artigo) s += 50;
      if (s > 0) res.push([s, i]);
    });
    res.sort((a, b) => b[0] - a[0]);
    const topo = res[0]?.[0] ?? 1;
    return res
      .slice(0, k)
      .map(([s, i]) => ({ ...this.trechos[i], relevancia: Math.round((100 * s) / topo) }));
  }
}
