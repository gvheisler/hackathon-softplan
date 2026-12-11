import type { Metadata } from "next";

import { ResearchApp } from "@/components/research/research-app";

export const metadata: Metadata = {
  title: "Pesquisa de preços",
  description: "Pesquisa de preços com dados do PNCP e estimativa de valor para o ETP.",
};

export default function PesquisaPage() {
  return <ResearchApp />;
}
