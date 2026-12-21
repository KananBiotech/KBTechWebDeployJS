import { Fish, Globe2, HeartHandshake, Server, Users } from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import Reveal from "../components/Reveal.jsx";
import ContactForm from "../components/ContactForm.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { PAGE_TEXT } from "../i18n/pagesTranslations.js";

const TEAM_ICONS = [Users, Server, Globe2];
const FOCUS_ICONS = [Fish, HeartHandshake, Globe2];

export default function About() {
  const { language } = useLanguage();
  const txt = (PAGE_TEXT[language] || PAGE_TEXT.en).about;

  return (
    <>
      <PageHeader eyebrow={txt.eyebrow} title={txt.title} accent={txt.accent}>
        {txt.subtitle}
      </PageHeader>

      <section className="bg-cream py-24 text-ink md:py-32">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <div className="grid gap-10 lg:grid-cols-12">
            <Reveal className="lg:col-span-5">
              <p className="text-xs font-semibold text-emerald">{txt.missionEyebrow}</p>
              <h2 className="mt-5 text-[clamp(2rem,4.5vw,3.5rem)] leading-[0.98] font-bold tracking-tight text-balance">
                {txt.missionTitle1} <span className="text-emerald">{txt.missionTitle2}</span>
              </h2>
            </Reveal>
            <Reveal delay={100} className="space-y-5 text-lg leading-relaxed text-ink/65 lg:col-span-6 lg:col-start-7">
              <p>{txt.missionP1}</p>
              <p>{txt.missionP2}</p>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="bg-ink-2 py-24 text-cream md:py-32">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <Reveal>
            <p className="text-xs font-semibold text-mint">{txt.teamEyebrow}</p>
            <h2 className="mt-5 max-w-3xl text-[clamp(2rem,4.5vw,3.5rem)] leading-[0.98] font-bold tracking-tight text-balance">
              {txt.teamHeading}
            </h2>
          </Reveal>
          <ol className="mt-14 grid gap-5 md:grid-cols-3">
            {txt.team.map((member, i) => {
              const Icon = TEAM_ICONS[i] || Users;
              return (
                <Reveal as="li" key={member.title} delay={i * 120} className="rounded-[26px] border border-cream/10 bg-ink p-8 transition-colors hover:border-mint/40">
                  <span className="grid size-12 place-items-center rounded-2xl bg-mint text-ink">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-8 text-2xl font-bold tracking-tight">{member.title}</h3>
                  <p className="mt-3 leading-relaxed text-cream/60">{member.body}</p>
                </Reveal>
              );
            })}
          </ol>
        </div>
      </section>

      <section className="bg-sage py-24 text-ink md:py-32">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <Reveal>
            <p className="text-xs font-semibold text-emerald">{txt.focusEyebrow}</p>
            <h2 className="mt-5 max-w-3xl text-[clamp(2rem,4.5vw,3.5rem)] leading-[0.98] font-bold tracking-tight">
              {txt.focusHeading}
            </h2>
          </Reveal>
          <div className="mt-10 grid gap-px overflow-hidden rounded-[26px] border border-ink/10 bg-ink/10 md:grid-cols-3">
            {txt.focus.map((item, i) => {
              const Icon = FOCUS_ICONS[i] || Fish;
              return (
                <Reveal key={item.title} delay={i * 100} className="bg-paper p-8">
                  <Icon className="size-6 text-emerald" aria-hidden="true" />
                  <h3 className="mt-6 text-xl font-bold tracking-tight">{item.title}</h3>
                  <p className="mt-2 leading-relaxed text-ink/60">{item.body}</p>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <section id="contact" className="bg-cream py-24 text-ink md:py-32">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <ContactForm />
        </div>
      </section>
    </>
  );
}
