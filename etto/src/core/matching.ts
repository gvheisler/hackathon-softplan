import { labelCpu, type ComputerSpec } from "./spec.ts";

/**
 * Compara a especificação pedida com a de um item do PNCP.
 * - `exata`: todo campo pedido foi confirmado na descrição do item.
 * - `parcial`: nada diverge, mas a descrição não informa algum campo pedido.
 * - `incompativel`: algum campo pedido diverge (outra categoria, CPU, RAM ou armazenamento).
 * Campos que o usuário não pediu não restringem a busca.
 */
export type NivelSimilaridade = "exata" | "parcial" | "incompativel";

export interface Similaridade {
  nivel: NivelSimilaridade;
  /** Campos pedidos que a descrição do item não informa. */
  naoInformados: string[];
  /** Diferenças que tornam o item incompatível (ou que só alertam, como geração). */
  divergencias: string[];
}

const fmtGb = (gb: number) => (gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`);

export function compararSpec(pedido: ComputerSpec, item: ComputerSpec): Similaridade {
  const naoInformados: string[] = [];
  const divergencias: string[] = [];
  let incompativel = false;

  const checar = <T>(
    campo: string,
    a: T | null,
    b: T | null,
    fmt: (v: T) => string,
    bloqueia = true,
  ) => {
    if (a === null) return;
    if (b === null) naoInformados.push(campo);
    else if (a !== b) {
      divergencias.push(`${campo}: pedido ${fmt(a)}, item ${fmt(b)}`);
      if (bloqueia) incompativel = true;
    }
  };

  if (pedido.categoria && item.categoria !== pedido.categoria) {
    divergencias.push(`categoria: item é ${item.categoria ?? "não identificado"}`);
    incompativel = true;
  }
  checar("processador", pedido.cpu, item.cpu, labelCpu);
  // Geração diferente não descarta (pode ser objeto similar), mas aparece para o servidor decidir.
  checar("geração", pedido.geracao, item.geracao, (g) => `${g}ª`, false);
  checar("memória RAM", pedido.ramGb, item.ramGb, fmtGb);
  checar("armazenamento", pedido.armazenamentoGb, item.armazenamentoGb, fmtGb);
  if (
    pedido.armazenamentoTipo &&
    item.armazenamentoTipo &&
    pedido.armazenamentoTipo !== item.armazenamentoTipo
  ) {
    divergencias.push(
      `tipo de armazenamento: pedido ${pedido.armazenamentoTipo}, item ${item.armazenamentoTipo}`,
    );
    incompativel = true;
  }

  const nivel: NivelSimilaridade = incompativel
    ? "incompativel"
    : naoInformados.length || divergencias.length
      ? "parcial"
      : "exata";
  return { nivel, naoInformados, divergencias };
}

/** Uma consulta é pesquisável quando diz o tipo de equipamento e ao menos uma característica. */
export function validarConsulta(spec: ComputerSpec): string | null {
  if (!spec.categoria)
    return 'Não identifiquei o tipo de equipamento. Diga se é notebook, computador (desktop), all-in-one ou chromebook, por exemplo: "notebook i5 16gb".';
  if (!spec.cpu && !spec.ramGb && !spec.armazenamentoGb)
    return 'Informe ao menos uma característica (processador, memória ou armazenamento), por exemplo: "computador i3 8gb ssd 256".';
  return null;
}
