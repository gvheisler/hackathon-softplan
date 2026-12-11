import type { Metadata } from "next";

import { RevisarApp } from "@/components/revisar/revisar-app";

export const metadata: Metadata = {
  title: "Revisar preço de referência",
  description:
    "Compara o preço de referência com compras similares homologadas no PNCP, com prioridade para SC, e cita a base legal.",
};

export default function RevisarPage() {
  return <RevisarApp />;
}
