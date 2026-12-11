import { Audience } from "@/components/landing/audience";
import { Comparison } from "@/components/landing/comparison";
import { Cta } from "@/components/landing/cta";
import { Faq } from "@/components/landing/faq";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { LegalBasis } from "@/components/landing/legal-basis";
import { Problem } from "@/components/landing/problem";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <Problem />
        <Comparison />
        <HowItWorks />
        <LegalBasis />
        <Audience />
        <Faq />
        <Cta />
      </main>
      <SiteFooter />
    </>
  );
}
