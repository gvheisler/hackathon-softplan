import { audience } from "@/content/landing";

export function Audience() {
  return (
    <section className="mx-auto max-w-[1160px] px-5 py-20 md:px-6">
      <h2 className="reveal mb-8 text-center text-3xl font-extrabold tracking-tight md:text-[34px]">
        Para a administração municipal
      </h2>
      <div className="reveal grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {audience.map((item) => (
          <div key={item.label} className="rounded-3xl bg-secondary px-6 py-7">
            <div className="text-[13px] font-extrabold tracking-[0.08em] text-accent-foreground uppercase">
              {item.label}
            </div>
            <p className="mt-2.5 text-[17px] leading-normal">{item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
