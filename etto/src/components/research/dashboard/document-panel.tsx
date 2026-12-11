"use client";

import { forwardRef, useState } from "react";
import { Check, Copy, Download, FileDown, FileText, Table2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate, type PriceMapRow } from "@/core";
import type { DocumentTab } from "@/lib/research/assistant";
import { cn } from "@/lib/utils";

interface Props {
  tab: DocumentTab;
  onTabChange: (tab: DocumentTab) => void;
  etp: string[];
  rows: PriceMapRow[];
  onExportCsv: () => void;
  /** Abre a impressão do relatório de pesquisa de preços (Salvar como PDF). */
  onPrint: () => void;
}

export const DocumentPanel = forwardRef<HTMLElement, Props>(function DocumentPanel(
  { tab, onTabChange, etp, rows, onExportCsv, onPrint },
  ref,
) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(etp.join("\n\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard indisponível (ex.: contexto não seguro): mantém o texto visível para cópia manual.
    }
  }

  return (
    <section
      ref={ref}
      className="scroll-mt-6 rounded-3xl border border-border bg-background p-5 sm:p-6"
    >
      <Tabs value={tab} onValueChange={(v) => onTabChange(v as DocumentTab)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="w-full sm:w-fit">
            <TabsTrigger value="etp" className="flex-1 sm:flex-none">
              <FileText />
              Estimativa do ETP
            </TabsTrigger>
            <TabsTrigger value="mapa" className="flex-1 sm:flex-none">
              <Table2 />
              Mapa de preços
            </TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap gap-2">
            {tab === "etp" ? (
              <Button variant="outline" size="sm" onClick={copy}>
                {copied ? <Check /> : <Copy />}
                {copied ? "Copiado" : "Copiar texto"}
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={onExportCsv}>
                <Download />
                Exportar (.csv)
              </Button>
            )}
            <Button size="sm" onClick={onPrint}>
              <FileDown />
              Baixar relatório (PDF)
            </Button>
          </div>
        </div>

        <TabsContent value="etp">
          <div className="rounded-2xl border border-sand bg-[#fbfaf6] px-5 py-5 sm:px-7 sm:py-6">
            <div className="mb-3 text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase">
              Estimativa do valor da contratação
            </div>
            <div className="flex flex-col gap-3.5 font-serif text-[15px] leading-relaxed text-foreground/90">
              {etp.map((p, i) => (
                <p
                  key={i}
                  className={cn(
                    "whitespace-pre-line",
                    p.startsWith("Atenção") &&
                      "rounded-2xl bg-destructive-soft px-4 py-3 text-[#912018]",
                  )}
                >
                  {p}
                </p>
              ))}
            </div>
          </div>
          <p className="mt-3 text-[13px] text-muted-foreground">
            Texto gerado por modelo fixo a partir da tabela; nenhum valor é produzido pelo
            assistente.
          </p>
        </TabsContent>

        <TabsContent value="mapa">
          <div className="overflow-x-auto rounded-2xl border border-sand">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead className="bg-[#fbfaf6] text-left text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Fonte</th>
                  <th className="px-4 py-3">Homologação</th>
                  <th className="px-4 py-3 text-right">Valor unitário</th>
                  <th className="px-4 py-3">Situação</th>
                  <th className="px-4 py-3">Justificativa</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ fonte, situacao, justificativa }, i) => (
                  <tr key={fonte.id} className="border-t border-sand">
                    <td className="px-4 py-3 text-muted-foreground tabular-nums">{i + 1}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold whitespace-nowrap">
                        {fonte.orgao} · {fonte.uf}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {fonte.unidade} · {fonte.descricao}
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{formatDate(fonte.dataHomologacao)}</td>
                    <td className="px-4 py-3 text-right font-bold whitespace-nowrap tabular-nums">
                      {formatCurrency(fonte.valorUnitario)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge size="sm" variant={situacao === "valido" ? "success" : "neutral"}>
                        {situacao === "valido" ? "Válido" : "Desconsiderado"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{justificativa}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>
    </section>
  );
});
