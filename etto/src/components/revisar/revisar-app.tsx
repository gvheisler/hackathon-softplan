"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, ArrowUp, Scale, Sparkles } from "lucide-react";

import { AppHeader } from "@/components/research/app-header";
import { Button } from "@/components/ui/button";
import { lerPreco, montarPergunta, revisar } from "@/lib/revisar/api";
import type { DashboardRevisao, MensagemRevisao } from "@/lib/revisar/types";
import { cn } from "@/lib/utils";

import { inline, Markdown } from "./markdown";
import { PainelRevisao } from "./painel-revisao";

interface Mensagem {
  id: number;
  role: "user" | "assistant";
  text: string;
  fontes?: string[];
  naoVerificados?: string[];
  /** Falha de rede ou do agente: aparece na tela, mas não volta no histórico. */
  falha?: boolean;
}

const EXEMPLOS = [
  { item: "Notebook Core i5, 8 GB de RAM, SSD de 256 GB", preco: "4.500" },
  { item: "Notebook Core i7, 16 GB de RAM, SSD de 512 GB", preco: "6.800" },
  { item: "Notebook Core i3, 8 GB de RAM, SSD de 256 GB", preco: "" },
];

const DICAS = [
  "Qual a base legal da pesquisa de preços?",
  "E se o preço de referência fosse R$ 4.000?",
];

function Avatar({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-navy",
        className,
      )}
      aria-hidden
    >
      <Sparkles className="size-3.5" />
    </span>
  );
}

function Fontes({ fontes }: { fontes: string[] }) {
  if (!fontes.length) return null;
  return (
    <details className="mt-3 rounded-2xl border border-border bg-background px-3 py-2 text-[13px]">
      <summary className="cursor-pointer font-semibold">Fontes ({fontes.length})</summary>
      <ul className="mt-2 flex flex-col gap-1.5">
        {fontes.map((f) => (
          <li key={f} className="leading-snug">
            {inline(f)}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Formulario({ onEnviar }: { onEnviar: (item: string, preco: number | null) => void }) {
  const [item, setItem] = useState("");
  const [preco, setPreco] = useState("");
  const precoLido = lerPreco(preco);
  const precoInvalido = preco.trim() !== "" && precoLido === null;

  return (
    <main className="dot-grid relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-16 sm:px-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_30%,rgb(255_205_7/0.22),transparent)]"
      />
      <div className="relative flex w-full max-w-[760px] animate-fade-up flex-col items-center gap-7">
        <div className="flex flex-col items-center gap-3 text-center">
          <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-balance sm:text-[40px]">
            O preço de referência está no mercado?
          </h1>
          <p className="max-w-[620px] text-base text-pretty text-muted-foreground sm:text-[17px]">
            Antes de publicar o edital, compare o preço de referência com compras similares
            homologadas no PNCP, com prioridade para Santa Catarina, e veja a base legal.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (item.trim() && !precoInvalido) onEnviar(item.trim(), precoLido);
          }}
          className="flex w-full flex-col gap-3 rounded-[28px] border border-input bg-background p-3 shadow-[0_12px_32px_-12px_rgb(11_31_58/0.18)] sm:flex-row sm:items-center sm:rounded-full sm:p-2 sm:pl-5"
        >
          <label htmlFor="item" className="sr-only">
            Descrição do item
          </label>
          <input
            id="item"
            autoFocus
            autoComplete="off"
            value={item}
            onChange={(e) => setItem(e.target.value)}
            placeholder="Ex.: notebook Core i5, 8 GB, SSD 256 GB"
            className="h-12 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground/70 sm:px-0 sm:text-[17px]"
          />
          <div className="flex items-center gap-2 sm:border-l sm:border-border sm:pl-3">
            <label htmlFor="preco" className="text-[15px] font-semibold text-muted-foreground">
              R$
            </label>
            <input
              id="preco"
              inputMode="decimal"
              autoComplete="off"
              value={preco}
              onChange={(e) => setPreco(e.target.value)}
              placeholder="preço (opcional)"
              aria-invalid={precoInvalido}
              aria-describedby="preco-ajuda"
              className={cn(
                "h-12 w-full min-w-0 bg-transparent text-base tabular-nums outline-none placeholder:text-muted-foreground/70 sm:w-40 sm:text-[17px]",
                precoInvalido && "text-destructive",
              )}
            />
            <Button
              type="submit"
              size="icon"
              className="size-12 shrink-0"
              aria-label="Revisar preço"
              disabled={!item.trim() || precoInvalido}
            >
              <ArrowRight className="size-5" />
            </Button>
          </div>
        </form>
        <p
          id="preco-ajuda"
          className={cn("-mt-4 text-[13px]", precoInvalido ? "text-destructive" : "sr-only")}
        >
          Digite o preço unitário em reais, por exemplo 4.500 ou 4.500,00.
        </p>

        <div className="flex flex-wrap justify-center gap-2">
          {EXEMPLOS.map((ex) => (
            <Button
              key={ex.item}
              variant="outline"
              size="sm"
              className="h-10 bg-background px-4 font-medium"
              onClick={() => onEnviar(ex.item, lerPreco(ex.preco))}
            >
              {ex.item.replace("Notebook ", "")}
              {ex.preco ? ` · R$ ${ex.preco}` : ""}
            </Button>
          ))}
        </div>

        <p className="text-center text-[13px] text-muted-foreground">
          Base: preços homologados de notebooks no PNCP · Lei nº 14.133/2021, art. 23 · IN SEGES/ME
          nº 65/2021 ·{" "}
          <Link href="/pesquisa" className="font-semibold text-navy underline underline-offset-2">
            Pesquisar preços do zero
          </Link>
        </p>
      </div>
    </main>
  );
}

export function RevisarApp() {
  const [item, setItem] = useState<string | null>(null);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [dashboard, setDashboard] = useState<DashboardRevisao | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [rascunho, setRascunho] = useState("");
  const proximoId = useRef(0);
  const controle = useRef<AbortController | null>(null);

  async function perguntar(texto: string, anteriores: Mensagem[]) {
    const historico: MensagemRevisao[] = anteriores
      .filter((m) => !m.falha)
      .map((m) => ({ role: m.role, text: m.text }));
    const atuais = [...anteriores, { id: proximoId.current++, role: "user" as const, text: texto }];
    setMensagens(atuais);
    setCarregando(true);

    controle.current?.abort();
    const c = new AbortController();
    controle.current = c;
    try {
      const r = await revisar(texto, historico, c.signal);
      if (c.signal.aborted) return;
      const resposta = r.resposta;
      if (resposta?.dashboard) setDashboard(resposta.dashboard);
      setMensagens((m) => [
        ...m,
        {
          id: proximoId.current++,
          role: "assistant",
          text: resposta?.texto || (r.ok ? "" : r.mensagem),
          fontes: resposta?.fontes,
          naoVerificados: resposta?.numeros_nao_verificados,
          falha: !r.ok,
        },
      ]);
    } catch {
      // cancelada por uma nova revisão
    } finally {
      if (controle.current === c) setCarregando(false);
    }
  }

  function iniciar(descricao: string, preco: number | null) {
    setItem(descricao);
    setDashboard(null);
    perguntar(montarPergunta(descricao, preco), []);
  }

  function reiniciar() {
    controle.current?.abort();
    setItem(null);
    setMensagens([]);
    setDashboard(null);
    setCarregando(false);
  }

  function enviar(texto: string) {
    const t = texto.trim();
    if (!t || carregando) return;
    setRascunho("");
    perguntar(t, mensagens);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-secondary lg:h-dvh lg:overflow-hidden">
      <AppHeader onNewSearch={item ? reiniciar : undefined} novaLabel="Nova revisão" />

      {item === null ? <Formulario onEnviar={iniciar} /> : null}

      {item !== null ? (
        <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
          <main className="min-w-0 flex-1 lg:overflow-y-auto">
            <div className="mx-auto flex max-w-[1100px] animate-fade-up flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
              {dashboard ? (
                <PainelRevisao dashboard={dashboard} item={item} />
              ) : (
                <div className="flex flex-col items-start gap-3 rounded-3xl border border-border bg-background px-6 py-8">
                  <Scale className="size-6 text-gold-600" aria-hidden />
                  <h1 className="text-2xl font-extrabold tracking-tight">{item}</h1>
                  <p className="text-[15px] text-muted-foreground">
                    {carregando
                      ? "O agente está buscando compras similares no PNCP e a base legal. Pode levar até um minuto."
                      : "O agente não devolveu dados de preço para este pedido. Veja a resposta ao lado."}
                  </p>
                </div>
              )}
            </div>
          </main>

          <aside className="flex h-[75dvh] shrink-0 flex-col border-t border-border bg-background lg:h-auto lg:w-[460px] lg:border-t-0 lg:border-l">
            <div className="flex items-center gap-3 border-b border-border px-5 py-4">
              <Avatar className="size-9 [&>svg]:size-[18px]" />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-bold">Agente Revisa Preço</div>
                <div className="text-xs text-muted-foreground">
                  Números e fontes copiados das ferramentas; confira antes de usar
                </div>
              </div>
            </div>

            <div
              className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-4 py-5"
              aria-live="polite"
            >
              <div className="flex flex-col gap-4">
                {mensagens.map((m) =>
                  m.role === "user" ? (
                    <div key={m.id} className="flex animate-fade-up justify-end">
                      <div className="max-w-[85%] rounded-3xl rounded-br-md bg-navy px-4 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-line text-white">
                        {m.text}
                      </div>
                    </div>
                  ) : (
                    <div key={m.id} className="flex animate-fade-up items-start gap-2">
                      <Avatar className="mt-0.5" />
                      <div
                        className={cn(
                          "max-w-[92%] min-w-0 rounded-3xl rounded-tl-md px-4 py-3 text-[14px] leading-relaxed",
                          m.falha ? "bg-destructive-soft" : "bg-secondary",
                        )}
                      >
                        <Markdown texto={m.text} />
                        {m.naoVerificados?.length ? (
                          <p className="mt-3 flex gap-1.5 rounded-2xl bg-accent px-3 py-2 text-[12.5px] font-semibold text-accent-foreground">
                            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                            Valores que não aparecem nas saídas das ferramentas e não foram
                            verificados: {m.naoVerificados.join(", ")}
                          </p>
                        ) : null}
                        <Fontes fontes={m.fontes ?? []} />
                      </div>
                    </div>
                  ),
                )}
                {carregando ? (
                  <div className="flex items-start gap-2">
                    <Avatar className="mt-0.5" />
                    <div
                      className="flex items-center gap-2 rounded-3xl rounded-tl-md bg-secondary px-4 py-3 text-[13px] text-muted-foreground"
                      aria-label="O agente está respondendo"
                    >
                      <span className="flex gap-1">
                        {[0, 150, 300].map((d) => (
                          <span
                            key={d}
                            className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60"
                            style={{ animationDelay: `${d}ms` }}
                          />
                        ))}
                      </span>
                      Analisando…
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-border px-4 py-4">
              <div className="flex flex-wrap gap-1.5">
                {DICAS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={carregando}
                    onClick={() => enviar(d)}
                    className="h-8 cursor-pointer rounded-full border border-border bg-secondary px-3 text-[13px] font-semibold text-foreground/80 transition-colors hover:border-gold-300 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {d}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  enviar(rascunho);
                }}
                className="flex items-center gap-2 rounded-full border border-input bg-background p-1.5 pl-4 transition-[border-color,box-shadow] focus-within:border-foreground focus-within:ring-[3px] focus-within:ring-ring/10"
              >
                <label htmlFor="revisar-chat" className="sr-only">
                  Mensagem para o agente
                </label>
                <input
                  id="revisar-chat"
                  autoComplete="off"
                  value={rascunho}
                  onChange={(e) => setRascunho(e.target.value)}
                  placeholder="Pergunte sobre a análise ou outro notebook…"
                  className="h-9 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground/70"
                />
                <Button
                  type="submit"
                  size="icon-sm"
                  aria-label="Enviar"
                  disabled={!rascunho.trim() || carregando}
                >
                  <ArrowUp />
                </Button>
              </form>
              <p className="text-center text-[11px] text-muted-foreground">
                A decisão final sobre o preço de referência cabe ao servidor responsável.
              </p>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
