import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/landing/logo";

export const metadata: Metadata = {
  title: "Pesquisa de preços",
};

// Placeholder: o protótipo (chat + dashboard) é a próxima etapa.
export default function PesquisaPage() {
  return (
    <main className="dot-grid flex flex-1 flex-col items-center justify-center gap-5 px-5 py-24 text-center">
      <Logo />
      <Badge>Em desenvolvimento</Badge>
      <h1 className="max-w-xl text-3xl font-extrabold tracking-tight text-balance md:text-4xl">
        O protótipo de pesquisa de preços estará disponível em breve.
      </h1>
      <Button asChild variant="outline" size="lg">
        <Link href="/">
          <ArrowLeft className="size-[18px]" />
          Voltar à página inicial
        </Link>
      </Button>
    </main>
  );
}
