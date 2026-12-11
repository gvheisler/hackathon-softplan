import { Download, FileText, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PriceAnalysis } from "@/core";
import type { ResearchDataset } from "@/lib/research/datasets";

interface Props {
  dataset: ResearchDataset;
  analysis: PriceAnalysis;
  region: string | null;
  onClearRegion: () => void;
  onGenerateEtp: () => void;
  onExportCsv: () => void;
}

export function SummaryHeader({
  dataset,
  analysis,
  region,
  onClearRegion,
  onGenerateEtp,
  onExportCsv,
}: Props) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase">
            Pesquisa de preços
          </div>
          <h1 className="mt-1 text-2xl leading-tight font-extrabold tracking-tight text-balance sm:text-[28px]">
            {dataset.titulo}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Abrangência: {region ? `região ${region}` : "Brasil"} · Período: últimos 12 meses ·
            Unidade: {dataset.unidade} · {dataset.contratacoesEncontradas} contratações,{" "}
            {dataset.fontes.length} itens equivalentes
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onExportCsv}>
            <Download />
            Exportar mapa (.csv)
          </Button>
          <Button onClick={onGenerateEtp}>
            <FileText />
            Gerar texto do ETP
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={analysis.atendeMinimo ? "success" : "destructive"} size="lg">
          {analysis.atendeMinimo ? "Mínimo de 3 preços atendido" : "Menos de 3 preços válidos"}
        </Badge>
        {region ? (
          <Badge variant="navy" size="lg" className="pr-1.5">
            Região: {region}
            <button
              type="button"
              onClick={onClearRegion}
              aria-label={`Remover filtro da região ${region}`}
              className="flex size-5 cursor-pointer items-center justify-center rounded-full hover:bg-white/20"
            >
              <X className="size-3.5" />
            </button>
          </Badge>
        ) : null}
        <span className="text-sm text-muted-foreground">
          Método: mediana · Critério de exclusão: Tukey (1,5 × IQR)
        </span>
      </div>
    </div>
  );
}
