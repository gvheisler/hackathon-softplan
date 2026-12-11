"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { MessageSquare } from "lucide-react";

import { analyzePrices, buildEtpEstimate, buildPriceMap, priceMapToCsv } from "@/core";
import {
  respond,
  summarize,
  type AssistantAction,
  type AssistantReply,
  type DocumentTab,
} from "@/lib/research/assistant";
import { conversar, pesquisar } from "@/lib/research/api";
import { findDataset, type ResearchDataset } from "@/lib/research/datasets";
import { statusById } from "@/lib/research/status";
import { downloadText } from "@/lib/download";

import { AppHeader } from "./app-header";
import { ChatPanel, type ChatAction, type ChatMessage } from "./chat-panel";
import { DocumentPanel } from "./dashboard/document-panel";
import { KpiGrid } from "./dashboard/kpi-grid";
import { PriceDistribution } from "./dashboard/price-distribution";
import { SourcesTable } from "./dashboard/sources-table";
import { SummaryHeader } from "./dashboard/summary-header";
import { EmptyResult } from "./empty-result";
import { SearchHome } from "./search-home";
import { SearchProgress } from "./search-progress";
import { PriceReport } from "./report/price-report";

type View = "home" | "loading" | "dash" | "empty";

const PHASE_MS = 650;
const REPLY_MS = 650;
const SERVIDOR = "Excluído pelo servidor";

const phasesFor = (dataset: ResearchDataset | null) => [
  `Ampliando a busca: ${dataset ? dataset.sinonimos.join(", ") : "sinônimos e variações"}`,
  "Consultando contratações concluídas no PNCP (últimos 12 meses)",
  "Verificando a equivalência dos itens",
  "Obtendo os preços homologados",
];

const TAB_LABEL: Record<DocumentTab, string> = {
  etp: "Estimativa do ETP",
  mapa: "Mapa de preços",
};

const clock = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Primeira ação relevante da resposta vira o chip exibido no chat. */
function chipFor(actions: AssistantAction[]): ChatAction | undefined {
  const a = actions[0];
  if (!a) return undefined;
  if (a.type === "exclude")
    return a.region
      ? { kind: "filter", label: `Filtro: região ${a.region}` }
      : {
          kind: "filter",
          label: `${a.ids.length} ${a.ids.length === 1 ? "preço desconsiderado" : "preços desconsiderados"}`,
        };
  if (a.type === "reset") return { kind: "reset", label: "Exclusões desfeitas" };
  return { kind: "tab", label: `Aba: ${TAB_LABEL[a.tab]}`, tab: a.tab };
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

export function ResearchApp() {
  const [view, setView] = useState<View>("home");
  const [query, setQuery] = useState("");
  const [dataset, setDataset] = useState<ResearchDataset | null>(null);
  const [phase, setPhase] = useState(0);
  const [exclusions, setExclusions] = useState<Record<string, string>>({});
  const [region, setRegion] = useState<string | null>(null);
  const [tab, setTab] = useState<DocumentTab>("etp");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState(false);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const busca = useRef<AbortController | null>(null);
  const regionIds = useRef<string[]>([]);
  const [fonte, setFonte] = useState<"pncp" | "ilustrativo" | null>(null);
  const [chatMode, setChatMode] = useState<"ia" | "simulado" | null>(null);
  const nextId = useRef(0);
  const docRef = useRef<HTMLElement>(null);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const message = (
    role: ChatMessage["role"],
    text: string,
    reply?: Omit<AssistantReply, "text">,
  ): ChatMessage => ({
    id: nextId.current++,
    role,
    text,
    time: clock(),
    items: reply?.items,
    note: reply?.note,
    action: reply ? chipFor(reply.actions) : undefined,
  });

  const analysis = useMemo(
    () =>
      dataset
        ? analyzePrices(dataset.fontes, { unidade: dataset.unidade, exclusoesServidor: exclusions })
        : null,
    [dataset, exclusions],
  );
  const status = useMemo(() => (analysis ? statusById(analysis) : new Map()), [analysis]);
  const rows = useMemo(() => (analysis ? buildPriceMap(analysis) : []), [analysis]);
  const etp = useMemo(
    () =>
      dataset && analysis
        ? buildEtpEstimate(
            {
              item: dataset.titulo,
              periodoMeses: 12,
              abrangencia: region ? `restrita à região ${region}` : "nacional",
            },
            analysis,
          )
        : [],
    [dataset, analysis, region],
  );

  function start(q: string) {
    clearTimers();
    busca.current?.abort();
    const controle = new AbortController();
    busca.current = controle;
    setQuery(q);
    setDataset(null);
    setExclusions({});
    setRegion(null);
    setTab("etp");
    setTyping(false);
    setPhase(0);
    setView("loading");

    const phases = phasesFor(findDataset(q));
    phases.forEach((_, i) => later(() => setPhase(i + 1), PHASE_MS * (i + 1)));
    const animacao = new Promise((r) => later(() => r(null), PHASE_MS * (phases.length + 1)));

    // Busca real (base local + PNCP sob demanda). Se a rota falhar, cai nos dados ilustrativos.
    Promise.all([pesquisar(q, controle.signal), animacao])
      .then(([resposta]) => {
        if (controle.signal.aborted) return;
        let found: ResearchDataset | null = null;
        let avisos: string[] = [];
        if (resposta.ok) {
          found = resposta.dataset.fontes.length ? resposta.dataset : null;
          avisos = resposta.avisos;
          setFonte("pncp");
        } else if (resposta.motivo === "falha") {
          console.warn(
            "[pesquisa] API indisponível, usando dados ilustrativos:",
            resposta.mensagem,
          );
          found = findDataset(q);
          setFonte("ilustrativo");
        }
        if (!found) {
          setView("empty");
          return;
        }
        const initial = analyzePrices(found.fontes, { unidade: found.unidade });
        setDataset(found);
        setMessages([
          message("user", q),
          message(
            "assistant",
            [summarize({ dataset: found, analysis: initial }), ...avisos].join("\n\n"),
          ),
        ]);
        setView("dash");
      })
      .catch(() => {});
  }

  function reset() {
    clearTimers();
    setView("home");
    setDataset(null);
    setMessages([]);
  }

  function focusDocument(next: DocumentTab) {
    setTab(next);
    requestAnimationFrame(() =>
      docRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }

  function apply(actions: AssistantAction[]) {
    for (const action of actions) {
      if (action.type === "exclude") {
        setExclusions((prev) => ({
          ...prev,
          ...Object.fromEntries(action.ids.map((id) => [id, action.justificativa])),
        }));
        if (action.region) {
          setRegion(action.region);
          regionIds.current = action.ids;
        }
      } else if (action.type === "reset") {
        setExclusions({});
        setRegion(null);
      } else {
        focusDocument(action.tab);
      }
    }
  }

  function respondMock(text: string) {
    if (!dataset || !analysis) return;
    const reply = respond(text, {
      dataset,
      analysis,
      hasExclusions: Object.keys(exclusions).length > 0,
    });
    later(() => {
      setTyping(false);
      setMessages((m) => [...m, message("assistant", reply.text, reply)]);
      apply(reply.actions);
    }, REPLY_MS);
  }

  /** Chat real (/api/chat, Claude + tools) com streaming; sem chave no servidor, usa o simulado. */
  async function send(text: string) {
    if (!dataset || !analysis) return;
    const historico = [...messages, message("user", text)];
    setMessages(historico);
    setTyping(true);

    const id = nextId.current++;
    const acoes: AssistantAction[] = [];
    let texto = "";
    const atualizar = () =>
      setMessages((m) => {
        const atual: ChatMessage = {
          id,
          role: "assistant",
          text: texto,
          time: clock(),
          action: chipFor(acoes),
        };
        return m.some((x) => x.id === id) ? m.map((x) => (x.id === id ? atual : x)) : [...m, atual];
      });

    try {
      const status = await conversar(
        historico.map((m) => ({ role: m.role, text: m.text })),
        { consulta: query, exclusoes: exclusions },
        (ev) => {
          if (ev.type === "text") {
            texto += ev.delta;
            setTyping(false);
            atualizar();
          } else if (ev.type === "action") {
            acoes.push(ev.action);
            apply([ev.action]);
            atualizar();
          } else if (ev.type === "error") {
            texto += `${texto ? "\n\n" : ""}${ev.message}`;
            atualizar();
          }
        },
      );
      if (status === "indisponivel") {
        setChatMode("simulado");
        return respondMock(text);
      }
      setChatMode("ia");
      setTyping(false);
    } catch {
      setTyping(false);
      texto += `${texto ? "\n\n" : ""}Não consegui falar com o assistente agora.`;
      atualizar();
    }
  }

  function toggle(id: string, include: boolean) {
    setExclusions((prev) => {
      const next = { ...prev };
      if (include) delete next[id];
      else next[id] = SERVIDOR;
      return next;
    });
  }

  function clearRegion() {
    if (!region) return;
    // Desfaz pelos ids do filtro (a justificativa do chat real não segue um padrão de texto).
    const ids = new Set(regionIds.current);
    setExclusions((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([id]) => !ids.has(id))),
    );
    regionIds.current = [];
    setRegion(null);
  }

  // Data do relatório: definida na hora de imprimir (botão ou Ctrl+P), nunca no render.
  const [geradoEm, setGeradoEm] = useState<Date | null>(null);
  useEffect(() => {
    const antes = () => flushSync(() => setGeradoEm(new Date()));
    window.addEventListener("beforeprint", antes);
    return () => window.removeEventListener("beforeprint", antes);
  }, []);

  /** Relatório em PDF via "Salvar como PDF" do navegador; o título vira o nome do arquivo. */
  function printReport() {
    if (!dataset) return;
    flushSync(() => setGeradoEm(new Date()));
    const titulo = document.title;
    document.title = `relatorio-pesquisa-precos-${slug(dataset.titulo)}`;
    window.print();
    document.title = titulo;
  }

  function exportCsv() {
    if (!dataset) return;
    downloadText(`mapa-de-precos-${slug(dataset.titulo)}.csv`, priceMapToCsv(rows), "text/csv");
  }

  function undoFilter() {
    if (typing) return;
    send("Desfazer as exclusões");
  }

  const hasExclusions = Object.keys(exclusions).length > 0;
  // Só o filtro mais recente, e enquanto houver região ativa, oferece "Desfazer".
  const undoableId = region
    ? ([...messages].reverse().find((m) => m.action?.kind === "filter")?.id ?? null)
    : null;
  const hints = [
    hasExclusions ? "Desfazer as exclusões" : "Somente região Sul",
    "Por que houve exclusões?",
    "Redigir a estimativa",
  ];

  return (
    <>
      <div className="flex min-h-dvh flex-col bg-secondary lg:h-dvh lg:overflow-hidden print:hidden">
        <AppHeader
          onNewSearch={view === "home" ? undefined : reset}
          fonte={view === "dash" ? fonte : null}
        />

        {view === "home" ? <SearchHome onSearch={start} /> : null}
        {view === "loading" ? (
          <SearchProgress query={query} phases={phasesFor(findDataset(query))} phase={phase} />
        ) : null}
        {view === "empty" ? <EmptyResult query={query} onSearch={start} /> : null}

        {view === "dash" && dataset && analysis ? (
          <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
            <main className="min-w-0 flex-1 lg:overflow-y-auto">
              <div className="mx-auto flex max-w-[1240px] animate-fade-up flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
                <SummaryHeader
                  dataset={dataset}
                  analysis={analysis}
                  region={region}
                  onClearRegion={clearRegion}
                  onGenerateEtp={() => focusDocument("etp")}
                  onExportCsv={exportCsv}
                />
                <KpiGrid analysis={analysis} />
                <PriceDistribution fontes={dataset.fontes} analysis={analysis} status={status} />
                <SourcesTable fontes={dataset.fontes} status={status} onToggle={toggle} />
                <DocumentPanel
                  ref={docRef}
                  tab={tab}
                  onTabChange={setTab}
                  etp={etp}
                  rows={rows}
                  onExportCsv={exportCsv}
                  onPrint={printReport}
                />
              </div>
              {/* Mobile: atalho para o chat; sticky dentro do <main>, some ao chegar no painel. */}
              <div className="pointer-events-none sticky bottom-4 flex justify-end px-4 pb-4 lg:hidden">
                <a
                  href="#assistente"
                  className="pointer-events-auto flex h-12 items-center gap-2 rounded-full bg-navy pr-5 pl-4 text-sm font-bold text-white shadow-[0_12px_28px_-8px_rgb(11_31_58/0.5)]"
                >
                  <MessageSquare className="size-[18px]" />
                  Assistente
                </a>
              </div>
            </main>
            <ChatPanel
              mode={chatMode}
              messages={messages}
              typing={typing}
              hints={hints}
              undoableId={undoableId}
              onSend={send}
              onUndo={undoFilter}
              onOpenTab={focusDocument}
            />
          </div>
        ) : null}
      </div>
      {view === "dash" && dataset && analysis && geradoEm ? (
        <PriceReport
          dataset={dataset}
          analysis={analysis}
          etp={etp}
          consulta={query}
          regiao={region}
          ilustrativo={fonte === "ilustrativo"}
          geradoEm={geradoEm}
        />
      ) : null}
    </>
  );
}
