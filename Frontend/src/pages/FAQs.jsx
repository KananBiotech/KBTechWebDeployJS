import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Plus, Search } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader.jsx";
import { useUI } from "../context/UIContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { PAGE_TEXT } from "../i18n/pagesTranslations.js";

export default function FAQs() {
  const { openChat } = useUI();
  const { language } = useLanguage();
  const txt = (PAGE_TEXT[language] || PAGE_TEXT.en).faqs;

  const [query, setQuery] = useState("");
  const [cat, setCat] = useState(txt.allCat);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    setCat(txt.allCat);
    setOpen(0);
  }, [language, txt.allCat]);

  const cats = useMemo(
    () => [txt.allCat, ...new Set(txt.items.map((f) => f.cat))],
    [txt.allCat, txt.items],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return txt.items.filter(
      (f) => (cat === txt.allCat || f.cat === cat) && (!q || f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)),
    );
  }, [query, cat, txt.allCat, txt.items]);

  return (
    <>
      <PageHeader eyebrow={txt.eyebrow} title={txt.title} accent={txt.accent}>
        {txt.subtitle}
      </PageHeader>

      <section className="bg-cream py-20 text-ink md:py-28">
        <div className="mx-auto max-w-4xl px-5 md:px-8">
          <div className="mb-10 grid gap-px overflow-hidden rounded-[26px] border border-ink/10 bg-ink/10 sm:grid-cols-3">
            {txt.cards.map((card) => (
              <div key={card.title} className="bg-white p-5">
                <p className="text-[11px] font-semibold text-emerald">{card.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink/60">{card.body}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="relative md:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink/40" aria-hidden="true" />
              <label htmlFor="faq-search" className="sr-only">
                {txt.searchPlaceholder}
              </label>
              <input
                id="faq-search"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpen(0);
                }}
                placeholder={txt.searchPlaceholder}
                className="h-12 w-full rounded-full border border-ink/12 bg-white pr-4 pl-11 text-sm outline-none focus:border-emerald focus:ring-4 focus:ring-emerald/10 focus-visible:outline-none"
              />
            </div>
            <div className="no-scrollbar flex gap-2 overflow-x-auto" role="group" aria-label="Filter by category">
              {cats.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={cat === c}
                  onClick={() => {
                    setCat(c);
                    setOpen(0);
                  }}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                    cat === c ? "bg-ink text-cream" : "bg-white text-ink/65 hover:text-ink"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <ul className="mt-10 divide-y divide-ink/10 border-y border-ink/10">
            {results.map((f, i) => {
              const isOpen = open === i;
              const id = `faq-${i}`;
              return (
                <li key={`${language}-${i}`}>
                  <h2>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={id}
                      onClick={() => setOpen(isOpen ? -1 : i)}
                      className="group flex w-full items-center gap-5 py-6 text-left"
                    >
                      <span className="hidden w-24 shrink-0 text-[11px] font-medium text-ink/45 sm:block">
                        {f.cat}
                      </span>
                      <span className="flex-1 text-lg font-semibold tracking-tight transition-colors group-hover:text-emerald md:text-xl">
                        {f.q}
                      </span>
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full border transition-all duration-300 ${
                          isOpen ? "rotate-45 border-ink bg-ink text-cream" : "border-ink/15"
                        }`}
                      >
                        <Plus className="size-4" aria-hidden="true" />
                      </span>
                    </button>
                  </h2>
                  <div
                    id={id}
                    role="region"
                    className={`grid transition-[grid-template-rows] duration-400 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                  >
                    <div className="overflow-hidden">
                      <p className="max-w-2xl pb-7 leading-relaxed text-ink/65 sm:pl-29">{f.a}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {results.length === 0 && (
            <p className="py-16 text-center text-ink/55">{txt.noResults} &ldquo;{query}&rdquo;.</p>
          )}

          <div className="mt-16 flex flex-col items-start justify-between gap-6 rounded-[26px] bg-ink p-8 text-cream md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">{txt.stillCurious}</h2>
              <p className="mt-1 text-cream/60">{txt.stillSub}</p>
            </div>
            <button
              type="button"
              onClick={() => openChat(query)}
              className="h-12 rounded-xl bg-mint px-6 font-semibold text-ink transition-colors hover:bg-mint-soft"
            >
              {txt.askBtn}
            </button>
          </div>

          <div className="mt-8 rounded-[26px] border border-ink/10 bg-white p-7 sm:p-9">
            <p className="text-[11px] font-semibold text-emerald">{txt.moreEyebrow}</p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight">{txt.moreTitle}</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-ink/60">{txt.moreBody}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={() => openChat()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-cream hover:bg-emerald">
                {txt.openBtn} <ArrowUpRight className="size-4" aria-hidden="true" />
              </button>
              <Link to="/contact" className="inline-flex h-11 items-center rounded-xl border border-ink/15 px-5 text-sm font-semibold text-ink hover:border-emerald hover:text-emerald">
                {txt.contactBtn}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
