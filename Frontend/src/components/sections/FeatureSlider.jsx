import { Droplets, Fish, Globe2, HeartHandshake, Server, Sprout, Users } from "lucide-react";
import Reveal from "../Reveal.jsx";
import CardSlider from "../CardSlider.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";

export default function FeatureSlider() {
  const { t } = useLanguage();

  const features = [
    { icon: Fish, tag: t("feat.f1Tag"), title: t("feat.f1Title"), body: t("feat.f1Body"), tone: "bg-ink text-cream" },
    { icon: Droplets, tag: t("feat.f2Tag"), title: t("feat.f2Title"), body: t("feat.f2Body"), tone: "bg-paper text-ink" },
    { icon: Sprout, tag: t("feat.f3Tag"), title: t("feat.f3Title"), body: t("feat.f3Body"), tone: "bg-mint text-ink" },
    { icon: Server, tag: t("feat.f4Tag"), title: t("feat.f4Title"), body: t("feat.f4Body"), tone: "bg-paper text-ink" },
    { icon: HeartHandshake, tag: t("feat.f5Tag"), title: t("feat.f5Title"), body: t("feat.f5Body"), tone: "bg-ink text-cream" },
    { icon: Globe2, tag: t("feat.f6Tag"), title: t("feat.f6Title"), body: t("feat.f6Body"), tone: "bg-amber text-ink" },
    { icon: Users, tag: t("feat.f7Tag"), title: t("feat.f7Title"), body: t("feat.f7Body"), tone: "bg-paper text-ink" },
  ];

  return (
    <section className="overflow-hidden bg-sage py-16 text-ink sm:py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <Reveal>
            <p className="text-xs font-semibold text-emerald">{t("feat.eyebrow")}</p>
            <h2 className="mt-5 max-w-2xl text-[clamp(2.2rem,4.5vw,3.6rem)] leading-[1.08] font-bold tracking-tight text-balance">
              {t("feat.title")}
            </h2>
          </Reveal>
          <Reveal delay={100}>
            <p className="max-w-sm leading-relaxed text-pretty text-ink/60">
              {t("feat.body")}
            </p>
          </Reveal>
        </div>

        <Reveal className="mt-10 sm:mt-14" delay={150}>
          <CardSlider
            label="KBTech focus areas"
            items={features}
            renderCard={(f, i) => {
              const Icon = f.icon;
              return (
                <article
                  className={`feature-card group flex h-[340px] flex-col justify-between rounded-[26px] p-6 transition-transform duration-500 hover:-translate-y-2 sm:h-[380px] sm:p-7 ${f.tone} ${
                    f.tone.includes("paper") ? "border border-ink/10" : ""
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <span className="grid size-12 place-items-center rounded-2xl border border-current/20 transition-transform duration-500 group-hover:rotate-[-8deg]">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-medium opacity-55">
                      {String(i + 1).padStart(2, "0")} · {f.tag}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-2xl leading-tight font-bold tracking-tight">{f.title}</h3>
                    <p className="mt-3 text-[15px] leading-relaxed opacity-70">{f.body}</p>
                  </div>
                </article>
              );
            }}
          />
        </Reveal>
      </div>
    </section>
  );
}
