import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { faq } from "@/content/landing";

export function Faq() {
  return (
    <section id="perguntas" className="mx-auto max-w-[820px] px-5 pb-20 md:px-6 md:pb-24">
      <h2 className="reveal mb-7 text-center text-3xl font-extrabold tracking-tight md:text-[34px]">
        Perguntas frequentes
      </h2>
      <Accordion type="single" collapsible className="reveal flex flex-col gap-2.5">
        {faq.map((item, i) => (
          <AccordionItem key={item.question} value={`q${i}`}>
            <AccordionTrigger>{item.question}</AccordionTrigger>
            <AccordionContent>{item.answer}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
