import { useState } from "react";
import { ArrowUp, CloudSun, Droplets, Globe2, Stethoscope } from "lucide-react";
import Reveal from "../Reveal.jsx";
import { useUI } from "../../context/UIContext.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";

export default function AnswerSection() {
  const { openChat } = useUI();
  const { t } = useLanguage();
  const [draft, setDraft] = useState("");

  const stats = [
    { value: "01", label: t("ans.stat1") },
    { value: "360°", label: t("ans.stat2") },
    { value: "24/7", label: t("ans.stat3") },
  ];

  const highlights = [
    { icon: Droplets, title: t("ans.extra1Title"), body: t("ans.extra1Body") },
    { icon: CloudSun, title: t("ans.extra2Title"), body: t("ans.extra2Body") },
    { icon: Globe2, title: t("ans.extra3Title"), body: t("ans.extra3Body") },
    { icon: Stethoscope, title: t("ans.extra4Title"), body: t("ans.extra4Body") },
  ];

  return (
    <section className="relative overflow-hidden bg-ink-2 py-16 text-cream sm:py-24 md:py-32">
      <div
        className="pointer-events-none absolute right-0 bottom-0 h-[500px] w-[700px] translate-x-1/3 translate-y-1/3 rounded-full bg-mint/10 blur-[120px]"
        aria-hidden="true"
      />
      <div className="relative mx-auto max-w-7xl px-5 md:px-8">
        <div className="grid grid-cols-1 items-center gap-10 sm:gap-14 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 lg:col-span-5 lg:pt-2">
            <Reveal>
              <p className="text-xs font-semibold text-mint">{t("ans.eyebrow")}</p>
              <h2 className="mt-5 text-[clamp(2.2rem,4.5vw,3.6rem)] leading-[1.08] font-bold tracking-tight text-balance">
                {t("ans.title1")} <span className="text-mint">{t("ans.title2")}</span>
              </h2>
              <p className="mt-6 max-w-md leading-relaxed text-pretty text-cream/70">
                {t("ans.body")}
              </p>
            </Reveal>

            <Reveal delay={120}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  openChat(draft);
                  setDraft("");
                }}
                className="mt-8 flex items-center gap-2 rounded-2xl border border-cream/15 bg-ink p-2 pl-4 transition-colors focus-within:border-mint"
              >
                <label htmlFor="try-question" className="sr-only">
                  {t("ans.placeholder")}
                </label>
                <input
                  id="try-question"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t("ans.placeholder")}
                  className="min-w-0 flex-1 bg-transparent py-2 text-sm text-cream outline-none placeholder:text-cream/40 focus-visible:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Ask the assistant"
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-mint text-ink transition-transform hover:scale-105"
                >
                  <ArrowUp className="size-4" />
                </button>
              </form>
            </Reveal>

            <dl className="mt-9 grid grid-cols-3 gap-3 border-t border-cream/10 pt-6 sm:mt-10 sm:gap-4 sm:pt-8">
              {stats.map((s, i) => (
                <Reveal key={s.value} delay={i * 80}>
                  <dt className="sr-only">{s.label}</dt>
                  <dd className="text-3xl font-bold tracking-tight text-cream md:text-4xl">{s.value}</dd>
                  <dd className="mt-2 text-xs leading-snug text-cream/55">{s.label}</dd>
                </Reveal>
              ))}
            </dl>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {highlights.map((item, i) => {
              const Icon = item.icon;
              return (
                <Reveal
                  key={item.title}
                  delay={i * 80}
                  className="flex h-full flex-col rounded-2xl border border-cream/10 bg-ink p-6 transition-colors hover:border-mint/35"
                >
                  <span className="grid size-11 place-items-center rounded-xl bg-mint/12 text-mint">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight text-cream">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-cream/65">{item.body}</p>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
