import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import Reveal from "../Reveal.jsx";
import Marquee from "../Marquee.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";

export default function CtaBand() {
  const { t } = useLanguage();
  return (
    <section className="relative overflow-hidden bg-cream pt-16 text-ink sm:pt-24 md:pt-32">
      <Marquee
        slow
        separator="✦"
        items={[t("cta.marquee1"), t("cta.marquee2"), t("cta.marquee3")]}
        className="text-[clamp(3rem,9vw,8rem)] leading-none font-bold tracking-tight text-ink/[0.07]"
      />
      <div className="mx-auto max-w-7xl px-5 py-12 sm:py-16 md:px-8 md:py-24">
        <Reveal className="relative overflow-hidden rounded-[26px] bg-ink p-6 text-cream sm:rounded-[32px] sm:p-8 md:p-14">
          <div className="pointer-events-none absolute -top-20 -right-20 size-80 rounded-full bg-mint/20 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-col justify-between gap-10 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold text-mint">{t("cta.eyebrow")}</p>
              <h2 className="mt-5 max-w-2xl text-[clamp(2.25rem,5vw,4.25rem)] leading-[0.95] font-bold tracking-tight text-balance">
                {t("cta.title1")} <span className="text-mint">{t("cta.title2")}</span>
              </h2>
              <p className="mt-5 max-w-2xl leading-relaxed text-cream/65">{t("cta.body")}</p>
            </div>
            <div className="flex flex-col gap-3 min-[390px]:flex-row min-[390px]:flex-wrap">
              <Link
                to="/contact"
                className="group inline-flex h-14 items-center justify-center gap-3 rounded-2xl bg-mint px-5 font-semibold text-ink transition-colors hover:bg-mint-soft min-[390px]:px-7"
              >
                {t("cta.primary")}
                <ArrowUpRight className="size-5 transition-transform group-hover:rotate-45" aria-hidden="true" />
              </Link>
              <Link
                to="/about"
                className="inline-flex h-14 items-center justify-center rounded-2xl border border-cream/20 px-5 font-semibold text-cream transition-colors hover:border-cream min-[390px]:px-7"
              >
                {t("cta.secondary")}
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
