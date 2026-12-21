import { ArrowUpRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import Reveal from "../Reveal.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";

export default function HomeFaqSection() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(0);

  const questions = [
    { q: t("hfaq.q1"), a: t("hfaq.a1") },
    { q: t("hfaq.q2"), a: t("hfaq.a2") },
    { q: t("hfaq.q3"), a: t("hfaq.a3") },
    { q: t("hfaq.q4"), a: t("hfaq.a4") },
  ];

  return (
    <section className="bg-cream py-16 text-ink sm:py-24 md:py-32">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 md:px-8 lg:grid-cols-12 lg:gap-14">
        <Reveal className="lg:col-span-4">
          <p className="text-xs font-semibold text-emerald">{t("hfaq.eyebrow")}</p>
          <h2 className="mt-5 text-[clamp(2.2rem,4.5vw,3.6rem)] leading-[1.08] font-bold tracking-tight text-balance">
            {t("hfaq.title1")} <span className="text-emerald">{t("hfaq.title2")}</span>
          </h2>
          <p className="mt-5 max-w-sm leading-relaxed text-ink/60">{t("hfaq.body")}</p>
          <Link to="/faqs" className="mt-7 inline-flex items-center gap-2 font-semibold text-ink hover:text-emerald">
            {t("hfaq.viewAll")} <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </Reveal>

        <Reveal className="lg:col-span-8" delay={100}>
          <ul className="divide-y divide-ink/10 border-y border-ink/10">
            {questions.map((item, index) => {
              const isOpen = open === index;
              return (
                <li key={index}>
                  <button type="button" onClick={() => setOpen(isOpen ? -1 : index)} aria-expanded={isOpen} className="flex w-full items-center gap-5 py-5 text-left sm:py-6">
                    <span className="flex-1 text-lg font-semibold tracking-tight sm:text-xl">{item.q}</span>
                    <span className={`grid size-9 shrink-0 place-items-center rounded-full border border-ink/15 transition-all ${isOpen ? "rotate-45 bg-ink text-cream" : ""}`}><Plus className="size-4" aria-hidden="true" /></span>
                  </button>
                  {isOpen && <p className="max-w-2xl pb-6 leading-relaxed text-ink/60">{item.a}</p>}
                </li>
              );
            })}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
