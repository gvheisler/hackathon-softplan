import { Fragment, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Markdown mínimo para as respostas do agente: parágrafos, listas com "-",
 * títulos com "#", **negrito**, [texto](url) e URLs soltas viram links.
 * Monta elementos React (sem HTML cru); só http(s) vira link.
 */

const INLINE = /(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+)/g;

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold break-all text-navy underline decoration-gold-500 decoration-2 underline-offset-2 hover:decoration-navy"
    >
      {children}
    </a>
  );
}

export function inline(texto: string): ReactNode[] {
  return texto.split(INLINE).map((parte, i) => {
    if (!parte) return null;
    if (parte.startsWith("**") && parte.endsWith("**"))
      return <strong key={i}>{inline(parte.slice(2, -2))}</strong>;
    const md = parte.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (md)
      return (
        <Link key={i} href={md[2]}>
          {md[1]}
        </Link>
      );
    if (/^https?:\/\//.test(parte)) {
      // Pontuação final ("...365.") não faz parte do link.
      const [, url, resto] = parte.match(/^(.*?)([.,;:]*)$/) ?? [parte, parte, ""];
      return (
        <Fragment key={i}>
          <Link href={url}>{url}</Link>
          {resto}
        </Fragment>
      );
    }
    return <Fragment key={i}>{parte.replace(/R\$ (?=\d)/g, "R$\u00a0")}</Fragment>;
  });
}

type Bloco = { tipo: "p" | "h"; texto: string } | { tipo: "ul"; itens: string[] };

function blocos(texto: string): Bloco[] {
  const saida: Bloco[] = [];
  let paragrafo: string[] = [];
  const fechar = () => {
    if (paragrafo.length) saida.push({ tipo: "p", texto: paragrafo.join("\n") });
    paragrafo = [];
  };
  for (const bruta of texto.split("\n")) {
    const linha = bruta.trimEnd();
    const item = linha.match(/^\s*[-*•]\s+(.*)$/);
    const titulo = linha.match(/^#{1,4}\s+(.*)$/);
    if (!linha.trim()) fechar();
    else if (titulo) {
      fechar();
      saida.push({ tipo: "h", texto: titulo[1] });
    } else if (item) {
      fechar();
      const ultimo = saida[saida.length - 1];
      if (ultimo?.tipo === "ul") ultimo.itens.push(item[1]);
      else saida.push({ tipo: "ul", itens: [item[1]] });
    } else paragrafo.push(linha);
  }
  fechar();
  return saida;
}

export function Markdown({ texto, className }: { texto: string; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      {blocos(texto).map((b, i) =>
        b.tipo === "ul" ? (
          <ul key={i} className="flex list-disc flex-col gap-1.5 pl-5 marker:text-gold-600">
            {b.itens.map((item, j) => (
              <li key={j}>{inline(item)}</li>
            ))}
          </ul>
        ) : b.tipo === "h" ? (
          <p key={i} className="font-bold">
            {inline(b.texto)}
          </p>
        ) : (
          <p key={i} className="whitespace-pre-line">
            {inline(b.texto)}
          </p>
        ),
      )}
    </div>
  );
}
