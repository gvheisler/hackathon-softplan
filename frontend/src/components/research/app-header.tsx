import Link from "next/link";
import { Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/landing/logo";

export function AppHeader({ onNewSearch }: { onNewSearch?: () => void }) {
  return (
    <header className="shrink-0 border-b border-border bg-background">
      <div className="h-1 bg-primary" />
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="PreçoCerto, página inicial" className="rounded-full">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <Badge variant="default" className="hidden sm:inline-flex">
            Dados ilustrativos
          </Badge>
          {onNewSearch ? (
            <Button variant="outline" size="sm" onClick={onNewSearch}>
              <Plus />
              Nova pesquisa
            </Button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
