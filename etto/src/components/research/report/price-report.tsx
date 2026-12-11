import { Logo } from "@/components/landing/logo";
import {
  describeExclusion,
  formatCurrency,
  formatDate,
  formatPercent,
  type PriceAnalysis,
  type PriceSource,
} from "@/core";
import type { ResearchDataset } from "@/lib/research/datasets";

/**
 * Relatório de pesquisa de preços (anexo ao ETP), só para impressão.
 * Modelo genérico: segue o conteúdo mínimo do art. 3º da IN SEGES/ME nº 65/2021
 * e deixa em branco os campos que dependem do órgão (processo, responsável).
 */
interface Props {
  dataset: ResearchDataset;
  analysis: PriceAnalysis;
  etp: string[];
  consulta: string;
  regiao: string | null;
  ilustrativo: boolean;
  geradoEm: Date;
}

const JANELA_MESES = 12;

function hojeIso(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function inicioJanela(d: Date) {
  const x = new Date(d);
  x.setMonth(x.getMonth() - JANELA_MESES);
  return hojeIso(x);
}

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Descrições do PNCP chegam a 1.500 caracteres; a íntegra fica no link da fonte. */
function resumir(texto: string, max = 180) {
  const t = texto.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

function linkCurto(url?: string) {
  if (!url) return "—";
  return url.replace(/^https?:\/\//, "");
}

const h2 = "mt-7 mb-2.5 text-[13px] font-extrabold tracking-[0.06em] text-navy uppercase";
const th = "border-b border-[#cbd5e1] px-2 py-1.5 text-left text-[10px] font-bold uppercase";
const td = "border-b border-[#e5e7eb] px-2 py-1.5 align-top";

function Campo({ rotulo, valor }: { rotulo: string; valor?: string }) {
  return (
    <div className="flex items-end gap-2">
      <span className="shrink-0 font-semibold">{rotulo}:</span>
      {valor ? (
        <span>{valor}</span>
      ) : (
        <span className="h-4 flex-1 border-b border-dotted border-[#94a3b8]" />
      )}
    </div>
  );
}

function TabelaFontes({
  fontes,
  justificativas,
}: {
  fontes: PriceSource[];
  justificativas?: string[];
}) {
  return (
    <table className="w-full border-collapse text-[10.5px] leading-snug">
      <thead className="table-header-group">
        <tr>
          <th className={th}>#</th>
          <th className={th}>Órgão / fornecedor</th>
          <th className={th}>Descrição do item</th>
          <th className={th}>Un.</th>
          <th className={th}>Homolog.</th>
          <th className={`${th} text-right`}>Valor unit.</th>
          <th className={th}>{justificativas ? "Motivo da exclusão" : "Fonte (PNCP)"}</th>
        </tr>
      </thead>
      <tbody>
        {fontes.map((f, i) => (
          <tr key={f.id} className="break-inside-avoid">
            <td className={`${td} tabular-nums`}>{i + 1}</td>
            <td className={`${td} w-[22%]`}>
              <div className="font-semibold">
                {f.orgao}
                {f.uf ? ` · ${f.uf}` : ""}
              </div>
              {f.fornecedor ? <div className="text-[#475569]">{f.fornecedor}</div> : null}
            </td>
            <td className={`${td} w-[34%] text-[#334155]`}>{resumir(f.descricao)}</td>
            <td className={td}>{f.unidade}</td>
            <td className={`${td} tabular-nums`}>{formatDate(f.dataHomologacao)}</td>
            <td className={`${td} text-right font-semibold whitespace-nowrap tabular-nums`}>
              {formatCurrency(f.valorUnitario)}
            </td>
            <td className={`${td} w-[18%] text-[#475569] ${justificativas ? "" : "break-all"}`}>
              {justificativas ? justificativas[i] : linkCurto(f.url)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PriceReport({
  dataset,
  analysis,
  etp,
  consulta,
  regiao,
  ilustrativo,
  geradoEm,
}: Props) {
  const hoje = hojeIso(geradoEm);
  const texto = etp.filter((p) => !p.startsWith("Fontes:"));
  const desconsiderados = analysis.desconsiderados;

  return (
    <article
      aria-hidden
      className="hidden bg-white font-sans text-[11.5px] leading-relaxed text-[#0f172a] print:block"
    >
      <header className="flex items-start justify-between gap-6 border-b-2 border-navy pb-3">
        <div>
          <div className="text-[10px] font-bold tracking-[0.08em] text-[#64748b] uppercase">
            Anexo ao Estudo Técnico Preliminar
          </div>
          <h1 className="mt-1 text-[20px] leading-tight font-extrabold text-navy">
            Relatório de pesquisa de preços
          </h1>
          <div className="mt-0.5 text-[10.5px] text-[#475569]">
            Lei nº 14.133/2021, art. 23 · IN SEGES/ME nº 65/2021
          </div>
        </div>
        <div className="shrink-0 pt-1">
          <Logo />
        </div>
      </header>

      {ilustrativo ? (
        <p className="mt-3 rounded border border-[#f59e0b] bg-[#fffbeb] px-3 py-2 text-[10.5px]">
          Atenção: este relatório usa dados ilustrativos de demonstração, não dados reais do PNCP.
        </p>
      ) : null}

      <section className="mt-4 grid grid-cols-2 gap-x-8 gap-y-2">
        <Campo rotulo="Órgão / entidade" />
        <Campo rotulo="Processo nº" />
        <Campo rotulo="Data da pesquisa" valor={`${formatDate(hoje)}, ${hora(geradoEm)}`} />
        <Campo rotulo="Setor requisitante" />
      </section>

      <h2 className={h2}>1. Objeto</h2>
      <table className="w-full border-collapse text-[11px]">
        <tbody>
          <tr>
            <td className={`${td} w-[32%] font-semibold`}>Item pesquisado</td>
            <td className={td}>{dataset.titulo}</td>
          </tr>
          <tr>
            <td className={`${td} font-semibold`}>Descrição informada</td>
            <td className={td}>{consulta}</td>
          </tr>
          <tr>
            <td className={`${td} font-semibold`}>Unidade de fornecimento</td>
            <td className={td}>{dataset.unidade}</td>
          </tr>
        </tbody>
      </table>

      <h2 className={h2}>2. Parâmetros e fontes consultadas</h2>
      <table className="w-full border-collapse text-[11px]">
        <tbody>
          <tr>
            <td className={`${td} w-[32%] font-semibold`}>Fonte</td>
            <td className={td}>
              Contratações similares de outros entes públicos registradas no Portal Nacional de
              Contratações Públicas (PNCP), conforme art. 5º, II, da IN SEGES/ME nº 65/2021.
            </td>
          </tr>
          <tr>
            <td className={`${td} font-semibold`}>Período</td>
            <td className={td}>
              Preços homologados de {formatDate(inicioJanela(geradoEm))} a {formatDate(hoje)} (
              {JANELA_MESES} meses anteriores à pesquisa).
            </td>
          </tr>
          <tr>
            <td className={`${td} font-semibold`}>Abrangência</td>
            <td className={td}>{regiao ? `Restrita à região ${regiao}` : "Nacional"}</td>
          </tr>
          <tr>
            <td className={`${td} font-semibold`}>Contratações analisadas</td>
            <td className={td}>
              {dataset.contratacoesEncontradas} contratações com resultado; {dataset.fontes.length}{" "}
              preços de itens equivalentes ao objeto.
            </td>
          </tr>
        </tbody>
      </table>

      <h2 className={h2}>3. Metodologia</h2>
      <p>
        Os preços foram comparados na mesma unidade de fornecimento. Valores destoantes foram
        identificados pelo critério de Tukey e desconsiderados quando fora do intervalo Q1 − 1,5 ×
        IQR a Q3 + 1,5 × IQR. Exclusões feitas pelo servidor são registradas com justificativa. O
        valor estimado é a mediana dos preços válidos, medida menos sensível a valores extremos,
        observado o mínimo de três preços (art. 6º, IN SEGES/ME nº 65/2021).
        {analysis.limites
          ? ` Intervalo aceito nesta pesquisa: ${formatCurrency(Math.max(analysis.limites.inferior, 0))} a ${formatCurrency(analysis.limites.superior)}.`
          : ""}
      </p>

      <h2 className={h2}>4. Resultado</h2>
      <div className="grid grid-cols-6 border border-[#cbd5e1] text-center">
        {[
          ["Preços válidos", String(analysis.n)],
          ["Menor", formatCurrency(analysis.menor)],
          ["Maior", formatCurrency(analysis.maior)],
          ["Média", formatCurrency(analysis.media)],
          ["Coef. variação", formatPercent(analysis.coeficienteVariacao)],
          ["Mediana", formatCurrency(analysis.mediana)],
        ].map(([r, v], i) => (
          <div
            key={r}
            className={i === 5 ? "bg-[#fff4cc] px-2 py-2" : "border-r border-[#cbd5e1] px-2 py-2"}
          >
            <div className="text-[9.5px] font-bold text-[#64748b] uppercase">{r}</div>
            <div className="mt-0.5 text-[12.5px] font-bold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      <p className="mt-2.5 font-semibold">
        Valor unitário estimado: {formatCurrency(analysis.mediana)} (mediana).
      </p>

      <h2 className={h2}>5. Texto para a seção de estimativa do ETP</h2>
      <div className="flex flex-col gap-2 border-l-2 border-[#e0a800] pl-3 font-serif text-[11.5px]">
        {texto.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      <h2 className={`${h2} break-before-page`}>6. Mapa de preços: preços válidos</h2>
      <TabelaFontes fontes={analysis.validos} />

      {desconsiderados.length ? (
        <>
          <h2 className={h2}>7. Preços desconsiderados</h2>
          <TabelaFontes
            fontes={desconsiderados.map((d) => d.fonte)}
            justificativas={desconsiderados.map((d) => describeExclusion(d.motivo))}
          />
        </>
      ) : null}

      <section className="mt-12 grid break-inside-avoid grid-cols-2 gap-10 text-[11px]">
        <div>
          <div className="border-t border-[#0f172a] pt-1.5">Responsável pela pesquisa</div>
          <div className="mt-3">
            <Campo rotulo="Matrícula" />
          </div>
        </div>
        <div>
          <div className="border-t border-[#0f172a] pt-1.5">Local e data</div>
        </div>
      </section>

      <footer className="mt-8 border-t border-[#e5e7eb] pt-2 text-[9.5px] text-[#64748b]">
        Gerado pelo Etto em {formatDate(hoje)} às {hora(geradoEm)} a partir de dados públicos do
        PNCP. Os valores são calculados por regra fixa a partir das fontes listadas; nenhum número é
        produzido por inteligência artificial. Confira as fontes antes de juntar ao processo.
      </footer>
    </article>
  );
}
