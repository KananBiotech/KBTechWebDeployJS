import Reveal from "../Reveal.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";

export default function CompanyProfile() {
  const { t } = useLanguage();
  const pillars = [
    { number: "01", title: t("profile.p1Title"), body: t("profile.p1Body") },
    { number: "02", title: t("profile.p2Title"), body: t("profile.p2Body") },
    { number: "03", title: t("profile.p3Title"), body: t("profile.p3Body") },
  ];

  return (
    <section className="bg-paper py-16 text-ink sm:py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <Reveal className="flex flex-col justify-center lg:col-span-5">
            <p className="text-xs font-semibold text-emerald">{t("profile.eyebrow")}</p>
            <h2 className="mt-5 text-[clamp(2.2rem,4.5vw,3.6rem)] leading-[1.08] font-bold tracking-tight text-balance">
              {t("profile.title1")} <span className="text-emerald">{t("profile.title2")}</span>
            </h2>
            <div className="mt-6 max-w-xl space-y-4 leading-relaxed text-ink/65">
              <p>{t("profile.body1")}</p>
              <p>{t("profile.body2")}</p>
            </div>
          </Reveal>
          <div className="grid h-full gap-px overflow-hidden rounded-[26px] border border-ink/10 bg-ink/10 md:grid-cols-3 lg:col-span-7">
            {pillars.map((pillar, index) => (
              <Reveal key={pillar.number} delay={index * 100} className="flex h-full flex-col justify-between bg-cream p-6 sm:p-7">
                <span className="text-sm font-semibold text-emerald">{pillar.number}</span>
                <div className="mt-8">
                  <h3 className="text-lg leading-snug font-bold tracking-tight text-ink">{pillar.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-ink/65">{pillar.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
        <Reveal delay={120} className="mt-8 rounded-[26px] bg-ink p-7 text-cream sm:p-9">
          <p className="text-xs font-semibold text-mint">{t("profile.teamEyebrow")}</p>
          <p className="mt-4 max-w-4xl text-lg leading-relaxed text-cream/70">{t("profile.teamBody")}</p>
        </Reveal>
      </div>
    </section>
  );
}
