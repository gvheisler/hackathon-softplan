import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { Logo } from "./logo";

const links = [
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#base-legal", label: "Base legal" },
  { href: "#perguntas", label: "Perguntas" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      <div className="h-1 bg-primary" />
      <nav
        aria-label="Principal"
        className="mx-auto flex h-[68px] max-w-[1160px] items-center justify-between gap-4 px-5 md:px-6"
      >
        <Link href="/" aria-label="PreçoCerto, página inicial" className="rounded-full">
          <Logo />
        </Link>
        <div className="flex items-center gap-1 md:gap-2">
          {links.map((link) => (
            <Button
              key={link.href}
              asChild
              variant="ghost"
              size="sm"
              className="hidden md:inline-flex"
            >
              <a href={link.href}>{link.label}</a>
            </Button>
          ))}
          <Button asChild className="ml-1">
            <Link href={siteConfig.appHref}>
              Acessar protótipo
              <ArrowRight className="transition-transform group-hover/button:translate-x-1" />
            </Link>
          </Button>
        </div>
      </nav>
    </header>
  );
}
