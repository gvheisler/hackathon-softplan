"use client";

import { useState } from "react";
import {
  ArrowUp,
  Check,
  FileText,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Sparkles,
  Undo2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type { DocumentTab, ReplyItem } from "@/lib/research/assistant";
import { cn } from "@/lib/utils";

/** Ação aplicada pelo assistente, exibida como chip abaixo da resposta. */
export type ChatAction =
  | { kind: "filter"; label: string }
  | { kind: "reset"; label: string }
  | { kind: "tab"; label: string; tab: DocumentTab };

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  /** Horário de envio já formatado (HH:mm). */
  time: string;
  items?: ReplyItem[];
  note?: string;
  action?: ChatAction;
}

interface Props {
  messages: ChatMessage[];
  typing: boolean;
  hints: string[];
  /** Id da mensagem cujo filtro ainda está ativo e pode ser desfeito pelo chip. */
  undoableId: number | null;
  onSend: (text: string) => void;
  onUndo: () => void;
  onOpenTab: (tab: DocumentTab) => void;
  /** "simulado" quando o servidor não tem chave da Anthropic. */
  mode?: "ia" | "simulado" | null;
}

const toneStyles: Record<ReplyItem["tone"], { dot: string; label: string }> = {
  destoante: { dot: "bg-destructive", label: "Destoante" },
  unidade: { dot: "bg-gold-600", label: "Unidade" },
  servidor: { dot: "bg-muted-foreground/60", label: "Servidor" },
};

function AssistantAvatar({ className }: { className?: string }) {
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

function ItemList({ items }: { items: ReplyItem[] }) {
  return (
    <ul className="mt-2.5 flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-background">
      {items.map((item) => (
        <li key={`${item.title}-${item.value}`} className="flex flex-col gap-0.5 px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-[13.5px] font-semibold">{item.title}</span>
            <span className="shrink-0 text-[13.5px] font-bold tabular-nums">{item.value}</span>
          </div>
          <div className="flex items-start gap-1.5 text-[12.5px] leading-snug text-muted-foreground">
            <span
              className={cn("mt-[5px] size-1.5 shrink-0 rounded-full", toneStyles[item.tone].dot)}
              aria-hidden
            />
            <span>
              <span className="sr-only">{toneStyles[item.tone].label}: </span>
              {item.detail}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function ActionChip({
  action,
  undoable,
  onUndo,
  onOpenTab,
  mode,
}: {
  action: ChatAction;
  undoable: boolean;
  onUndo: () => void;
  onOpenTab: (tab: DocumentTab) => void;
  /** "simulado" quando o servidor não tem chave da Anthropic. */
  mode?: "ia" | "simulado" | null;
}) {
  const Icon = action.kind === "tab" ? FileText : action.kind === "reset" ? RotateCcw : Check;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-success-soft px-2.5 text-xs font-bold text-success">
        <Icon className="size-3.5" />
        {action.label}
      </span>
      {action.kind === "filter" && undoable ? (
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-border bg-background px-2.5 text-xs font-semibold text-foreground/80 transition-colors hover:border-gold-300 hover:bg-accent"
        >
          <Undo2 className="size-3.5" />
          Desfazer
        </button>
      ) : null}
      {action.kind === "tab" ? (
        <button
          type="button"
          onClick={() => onOpenTab(action.tab)}
          className="inline-flex h-7 cursor-pointer items-center rounded-full border border-border bg-background px-2.5 text-xs font-semibold text-foreground/80 transition-colors hover:border-gold-300 hover:bg-accent"
        >
          Ir para o documento
        </button>
      ) : null}
    </div>
  );
}

export function ChatPanel({
  messages,
  typing,
  hints,
  undoableId,
  onSend,
  onUndo,
  onOpenTab,
  mode,
}: Props) {
  const [draft, setDraft] = useState("");
  const [collapsed, setCollapsed] = useState(false);

  function submit(text: string) {
    const t = text.trim();
    if (!t || typing) return;
    onSend(t);
    setDraft("");
  }

  if (collapsed) {
    // Só existe no desktop: no mobile o painel fica abaixo do dashboard e não recolhe.
    return (
      <aside className="hidden shrink-0 flex-col items-center gap-3 border-l border-border bg-background py-4 lg:flex lg:w-16">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Abrir o assistente"
          onClick={() => setCollapsed(false)}
        >
          <PanelRightOpen />
        </Button>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="relative cursor-pointer"
          aria-label={`Abrir o assistente (${messages.length} mensagens)`}
        >
          <AssistantAvatar className="size-9" />
          {typing ? (
            <span className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full bg-navy ring-2 ring-background" />
          ) : null}
        </button>
      </aside>
    );
  }

  return (
    <aside
      id="assistente"
      className="flex h-[70dvh] shrink-0 scroll-mt-0 flex-col border-t border-border bg-background lg:h-auto lg:w-[400px] lg:border-t-0 lg:border-l"
    >
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        <AssistantAvatar className="size-9 [&>svg]:size-[18px]" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[15px] font-bold">
            Assistente de pesquisa
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success">
              <span className="size-1.5 rounded-full bg-success" aria-hidden />
              online
            </span>
          </div>
          <div className="text-xs text-muted-foreground">
            Os valores vêm da tabela, nunca do assistente
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Recolher o assistente"
          className="hidden lg:inline-flex"
          onClick={() => setCollapsed(true)}
        >
          <PanelRightClose />
        </Button>
      </div>

      {/* column-reverse mantém a rolagem presa à última mensagem sem JS */}
      <div
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-4 py-5"
        aria-live="polite"
      >
        <div className="flex flex-col gap-4">
          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex animate-fade-up flex-col items-end gap-1">
                <div className="max-w-[85%] rounded-3xl rounded-br-md bg-navy px-4 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-line text-white">
                  {m.text}
                </div>
                <time className="pr-1 text-[11px] text-muted-foreground">{m.time}</time>
              </div>
            ) : (
              <div key={m.id} className="flex animate-fade-up items-start gap-2">
                <AssistantAvatar className="mt-0.5" />
                <div className="flex max-w-[88%] min-w-0 flex-col gap-1">
                  <div className="rounded-3xl rounded-tl-md bg-secondary px-4 py-3 text-[14.5px] leading-relaxed whitespace-pre-line text-foreground">
                    {m.text}
                    {m.items?.length ? <ItemList items={m.items} /> : null}
                    {m.note ? (
                      <p className="mt-2 text-[12.5px] text-muted-foreground">{m.note}</p>
                    ) : null}
                    {m.action ? (
                      <ActionChip
                        action={m.action}
                        undoable={m.id === undoableId}
                        onUndo={onUndo}
                        onOpenTab={onOpenTab}
                      />
                    ) : null}
                  </div>
                  <time className="pl-1 text-[11px] text-muted-foreground">{m.time}</time>
                </div>
              </div>
            ),
          )}
          {typing ? (
            <div className="flex items-start gap-2">
              <AssistantAvatar className="mt-0.5" />
              <div
                className="flex gap-1 rounded-3xl rounded-tl-md bg-secondary px-4 py-4"
                aria-label="O assistente está respondendo"
              >
                {[0, 150, 300].map((d) => (
                  <span
                    key={d}
                    className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60"
                    style={{ animationDelay: `${d}ms` }}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-border px-4 py-4">
        <div className="flex flex-wrap gap-1.5">
          {hints.map((h) => (
            <button
              key={h}
              type="button"
              disabled={typing}
              onClick={() => submit(h)}
              className="h-8 cursor-pointer rounded-full border border-border bg-secondary px-3 text-[13px] font-semibold text-foreground/80 transition-colors hover:border-gold-300 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              {h}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(draft);
          }}
          className="flex items-center gap-2 rounded-full border border-input bg-background p-1.5 pl-4 transition-[border-color,box-shadow] focus-within:border-foreground focus-within:ring-[3px] focus-within:ring-ring/10"
        >
          <label htmlFor="chat-input" className="sr-only">
            Mensagem para o assistente
          </label>
          <input
            id="chat-input"
            autoComplete="off"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Peça um ajuste na pesquisa…"
            className="h-9 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground/70"
          />
          <Button
            type="submit"
            size="icon-sm"
            aria-label="Enviar"
            disabled={!draft.trim() || typing}
          >
            <ArrowUp />
          </Button>
        </form>
        <p className="text-center text-[11px] text-muted-foreground">
          {mode === "simulado"
            ? "Protótipo: respostas simuladas, sem IA real."
            : "Os números vêm das ferramentas de cálculo; confira as fontes antes de usar."}
        </p>
      </div>
    </aside>
  );
}
