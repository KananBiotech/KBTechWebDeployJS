import { CalendarDays, ClipboardList, Fish, Waves } from "lucide-react";
import Reveal from "../Reveal.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";

export default function DocumentSection() {
  const { t } = useLanguage();
  const steps = [
    { n: "01", title: t("docSec.s1Title"), body: t("docSec.s1Body") },
    { n: "02", title: t("docSec.s2Title"), body: t("docSec.s2Body") },
    { n: "03", title: t("docSec.s3Title"), body: t("docSec.s3Body") },
  ];

  const practices = [
    { icon: Waves, title: t("docSec.c1Title"), body: t("docSec.c1Body") },
    { icon: ClipboardList, title: t("docSec.c2Title"), body: t("docSec.c2Body") },
    { icon: Fish, title: t("docSec.c3Title"), body: t("docSec.c3Body") },
    { icon: CalendarDays, title: t("docSec.c4Title"), body: t("docSec.c4Body") },
  ];

  return (
    <section id="how-it-works" className="relative bg-cream py-16 text-ink sm:py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="grid grid-cols-1 items-center gap-10 sm:gap-14 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 lg:col-span-5">
            <Reveal>
              <p className="text-xs font-semibold text-emerald">{t("docSec.eyebrow")}</p>
              <h2 className="mt-5 text-[clamp(2.2rem,4.5vw,3.6rem)] leading-[1.08] font-bold tracking-tight text-balance">
                {t("docSec.title1")} <span className="text-emerald">{t("docSec.title2")}</span>
              </h2>
              <p className="mt-6 max-w-md leading-relaxed text-pretty text-ink/60">
                {t("docSec.body")}
              </p>
            </Reveal>

            <ol className="mt-9 space-y-0 border-t border-ink/10 sm:mt-12">
              {steps.map((s, i) => (
                <Reveal as="li" key={s.n} delay={i * 100} className="group grid grid-cols-[3rem_1fr] gap-4 border-b border-ink/10 py-6">
                  <span className="text-sm font-medium text-ink/35 transition-colors group-hover:text-emerald">{s.n}</span>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight">{s.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink/60">{s.body}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {practices.map((item, i) => {
              const Icon = item.icon;
              return (
                <Reveal
                  key={item.title}
                  delay={i * 80}
                  className="flex h-full flex-col rounded-2xl border border-ink/10 bg-paper p-6 transition-colors hover:border-emerald/35"
                >
                  <span className="grid size-11 place-items-center rounded-xl bg-sage text-emerald">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight text-ink">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65">{item.body}</p>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
