"use client";

import { useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
}

interface Props {
  messages: ChatMessage[];
  typing: boolean;
  hints: string[];
  onSend: (text: string) => void;
}

export function ChatPanel({ messages, typing, hints, onSend }: Props) {
  const [draft, setDraft] = useState("");

  function submit(text: string) {
    const t = text.trim();
    if (!t || typing) return;
    onSend(t);
    setDraft("");
  }

  return (
    <aside
      id="assistente"
      className="flex h-[70dvh] shrink-0 scroll-mt-0 flex-col border-t border-border bg-background lg:h-auto lg:w-[400px] lg:border-t-0 lg:border-l"
    >
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        <span className="flex size-9 items-center justify-center rounded-full bg-primary text-navy">
          <Sparkles className="size-[18px]" />
        </span>
        <div>
          <div className="text-[15px] font-bold">Assistente de pesquisa</div>
          <div className="text-xs text-muted-foreground">
            Os valores vêm da tabela, nunca do assistente
          </div>
        </div>
      </div>

      {/* column-reverse mantém a rolagem presa à última mensagem sem JS */}
      <div
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-5 py-5"
        aria-live="polite"
      >
        <div className="flex flex-col gap-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                "max-w-[90%] animate-fade-up rounded-3xl px-4 py-3 text-[14.5px] leading-relaxed whitespace-pre-line",
                m.role === "user"
                  ? "self-end rounded-br-md bg-navy text-white"
                  : "self-start rounded-bl-md bg-secondary text-foreground",
              )}
            >
              {m.text}
            </div>
          ))}
          {typing ? (
            <div
              className="flex gap-1 self-start rounded-3xl rounded-bl-md bg-secondary px-4 py-4"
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
      </div>
    </aside>
  );
}
