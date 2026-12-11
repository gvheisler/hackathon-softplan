import Link from "next/link";
import { Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/landing/logo";

export function AppHeader({
  onNewSearch,
  fonte,
  novaLabel = "Nova pesquisa",
}: {
  onNewSearch?: () => void;
  /** Texto do botão de recomeçar. */
  novaLabel?: string;
  /** Origem dos dados da pesquisa aberta. */
  fonte?: "pncp" | "ilustrativo" | null;
}) {
  return (
    <header className="shrink-0 border-b border-border bg-background">
      <div className="h-1 bg-primary" />
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Etto, página inicial" className="rounded-full">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          {fonte ? (
            <Badge variant="default" className="hidden sm:inline-flex">
              {fonte === "pncp" ? "Dados do PNCP" : "Dados ilustrativos"}
            </Badge>
          ) : null}
          {onNewSearch ? (
            <Button variant="outline" size="sm" onClick={onNewSearch}>
              <Plus />
              {novaLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
