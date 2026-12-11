import { siteConfig } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-secondary">
      <div className="mx-auto flex max-w-[1160px] flex-wrap justify-between gap-3 px-5 py-7 text-sm text-muted-foreground md:px-6">
        <span className="font-bold text-foreground">
          {siteConfig.name} · Todos os direitos reservados · 2026
        </span>
        <span>Fonte de dados: Portal Nacional de Contratações Públicas (PNCP)</span>
      </div>
    </footer>
  );
}
