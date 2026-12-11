import { Fragment, type ReactNode } from "react";

/**
 * Markdown mínimo para as respostas do assistente: títulos, listas (- * • 1.),
 * **negrito**, *itálico*, `código`, [links](url) e URLs soltas (quebrando linha).
 */
const INLINE =
  /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+|\*[^*\s][^*]*\*)/g;

function linkCls() {
  return "font-medium text-primary underline underline-offset-2 break-all hover:text-primary/80";
}

function inline(texto: string, chave: string): ReactNode[] {
  return texto.split(INLINE).map((parte, i) => {
    const k = `${chave}-${i}`;
    if (!parte) return null;
    if (parte.startsWith("**") && parte.endsWith("**"))
      return (
        <strong key={k} className="font-semibold">
          {inline(parte.slice(2, -2), k)}
        </strong>
      );
    if (parte.startsWith("`") && parte.endsWith("`"))
      return (
        <code key={k} className="rounded bg-background/70 px-1 py-0.5 text-[13px]">
          {parte.slice(1, -1)}
        </code>
      );
    const md = parte.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (md)
      return (
        <a key={k} href={md[2]} target="_blank" rel="noreferrer" className={linkCls()}>
          {md[1]}
        </a>
      );
    if (/^https?:\/\//.test(parte)) {
      const url = parte.replace(/[.,;:]+$/, "");
      return (
        <Fragment key={k}>
          <a href={url} target="_blank" rel="noreferrer" className={linkCls()}>
            {url}
          </a>
          {parte.slice(url.length)}
        </Fragment>
      );
    }
    if (parte.length > 2 && parte.startsWith("*") && parte.endsWith("*"))
      return <em key={k}>{parte.slice(1, -1)}</em>;
    return <Fragment key={k}>{parte}</Fragment>;
  });
}

type Bloco =
  | { tipo: "p"; linhas: string[] }
  | { tipo: "h"; texto: string }
  | { tipo: "ul" | "ol"; itens: string[] };

const UL = /^\s*[-*•]\s*(?=\S)/;
const OL = /^\s*\d+[.)]\s+/;

function blocos(texto: string): Bloco[] {
  const out: Bloco[] = [];
  for (const bruta of texto.replace(/\r/g, "").split("\n")) {
    const linha = bruta.trimEnd();
    const ultimo = out.at(-1);
    if (!linha.trim()) {
      out.push({ tipo: "p", linhas: [] });
      continue;
    }
    const h = linha.match(/^\s*#{1,6}\s+(.*)$/) ?? linha.match(/^\s*\*\*([^*]+)\*\*:?\s*$/);
    if (h) {
      out.push({ tipo: "h", texto: h[1] });
      continue;
    }
    if (UL.test(linha) && !/^\s*\*\*/.test(linha)) {
      const item = linha.replace(UL, "");
      if (ultimo?.tipo === "ul") ultimo.itens.push(item);
      else out.push({ tipo: "ul", itens: [item] });
      continue;
    }
    if (OL.test(linha)) {
      const item = linha.replace(OL, "");
      if (ultimo?.tipo === "ol") ultimo.itens.push(item);
      else out.push({ tipo: "ol", itens: [item] });
      continue;
    }
    if ((ultimo?.tipo === "ul" || ultimo?.tipo === "ol") && ultimo.itens.length)
      ultimo.itens[ultimo.itens.length - 1] += ` ${linha.trim()}`;
    else if (ultimo?.tipo === "p") ultimo.linhas.push(linha);
    else out.push({ tipo: "p", linhas: [linha] });
  }
  return out.filter((b) => b.tipo !== "p" || b.linhas.length > 0);
}

export function ChatMarkdown({ text }: { text: string }) {
  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      {blocos(text).map((b, i) => {
        const k = `b${i}`;
        if (b.tipo === "h")
          return (
            <p key={k} className="pt-1 font-bold text-foreground">
              {inline(b.texto, k)}
            </p>
          );
        if (b.tipo === "ul" || b.tipo === "ol") {
          const Lista = b.tipo;
          return (
            <Lista
              key={k}
              className={`space-y-1 pl-5 marker:text-muted-foreground ${b.tipo === "ul" ? "list-disc" : "list-decimal"}`}
            >
              {b.itens.map((it, j) => (
                <li key={`${k}-${j}`}>{inline(it, `${k}-${j}`)}</li>
              ))}
            </Lista>
          );
        }
        if (b.tipo !== "p") return null;
        return (
          <p key={k}>
            {b.linhas.map((l, j) => (
              <Fragment key={`${k}-${j}`}>
                {j > 0 && <br />}
                {inline(l, `${k}-${j}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
