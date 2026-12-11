"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Popover } from "radix-ui";

/**
 * Descrição limitada a 2 linhas, para todas as linhas da tabela terem a mesma
 * altura. O link "Ver descrição completa" só aparece quando o texto foi cortado,
 * mas o espaço dele é sempre reservado.
 */
export function ItemDescription({ texto }: { texto: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [cortado, setCortado] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setCortado(el.scrollHeight > el.clientHeight + 1);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [texto]);

  return (
    <div>
      <p ref={ref} className="line-clamp-2 min-h-[2lh]">
        {texto}
      </p>
      {cortado ? (
        <Popover.Root>
          <Popover.Trigger asChild>
            <button
              type="button"
              className="mt-0.5 block h-4 cursor-pointer text-xs font-semibold text-link hover:underline focus-visible:underline focus-visible:outline-none"
            >
              Ver descrição completa
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              side="bottom"
              align="start"
              sideOffset={6}
              collisionPadding={16}
              className="z-50 max-h-[320px] w-[min(420px,calc(100vw-32px))] overflow-y-auto rounded-2xl border border-border bg-background p-4 text-sm leading-relaxed text-foreground shadow-[0_18px_36px_-14px_rgb(11_31_58/0.3)]"
            >
              <div className="mb-1.5 text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase">
                Descrição do item
              </div>
              {texto}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      ) : (
        <span aria-hidden className="mt-0.5 block h-4" />
      )}
    </div>
  );
}
