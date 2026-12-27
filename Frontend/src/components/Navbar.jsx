import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ArrowUpRight, Check, ChevronDown, Globe, LogOut, Menu, X } from "lucide-react";
import Logo from "./Logo.jsx";
import { useUI } from "../context/UIContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";

const ABOUT_LINKS = [
  { to: "/about", label: "About us", hint: "Our mission, team and aquascience" },
  { to: "/contact", label: "Contact us", hint: "Questions, partnerships and support" },
];

const linkBase =
  "relative rounded-full px-4 py-2 text-[15px] font-medium tracking-tight transition-colors duration-200";

function navClass({ isActive }) {
  return `${linkBase} ${isActive ? "text-cream" : "text-cream/65 hover:text-cream"}`;
}

export default function Navbar() {
  const { openWorkspace } = useUI();
  const { user, signOut } = useAuth();
  const { language, setLanguage, t, languages } = useLanguage();
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const aboutRef = useRef(null);
  const langRef = useRef(null);
  const activeLang = languages.find((l) => l.code === language) || languages[0];

  const translatedAboutLinks = [
    { to: "/about", label: t("nav.aboutUs"), hint: t("nav.aboutHint") },
    { to: "/contact", label: t("nav.contactUs"), hint: t("nav.contactHint") },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setAboutOpen(false);
    setLangOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!aboutOpen && !langOpen) return;
    const onClick = (e) => {
      if (aboutOpen && !aboutRef.current?.contains(e.target)) setAboutOpen(false);
      if (langOpen && !langRef.current?.contains(e.target)) setLangOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setAboutOpen(false);
        setLangOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [aboutOpen, langOpen]);

  const aboutActive = pathname === "/about" || pathname === "/contact";

  return (
    <header className="app-header sticky inset-x-0 top-0 z-50 h-0 overflow-visible">
      <div className="app-header-inner px-3 pt-2 sm:pt-3 md:px-5 md:pt-4">
      <nav
        aria-label="Primary"
        className={`app-nav mx-auto flex max-w-7xl items-center justify-between rounded-2xl px-3 py-2 transition-all duration-500 md:px-4 ${
          scrolled || mobileOpen
            ? "border border-cream/12 bg-ink/85 shadow-[0_20px_60px_-28px_rgba(0,0,0,0.85)] backdrop-blur-xl"
            : "border border-cream/10 bg-ink/80 shadow-[0_16px_40px_-28px_rgba(0,0,0,0.8)] backdrop-blur-xl lg:border-transparent lg:bg-transparent lg:shadow-none lg:backdrop-blur-none"
        }`}
      >
        <Logo />

        <ul className="hidden items-center gap-1 lg:flex">
          <li>
            <NavLink to="/" end className={navClass}>
              {t("nav.home")}
            </NavLink>
          </li>
          <li>
            <NavLink to="/community" className={navClass}>
              {t("nav.community")}
            </NavLink>
          </li>
          <li>
            <button
              type="button"
              onClick={openWorkspace}
              className={`${linkBase} flex items-center gap-2 ${
                pathname === "/workspace" || pathname === "/dashboard" ? "text-cream" : "text-cream/65 hover:text-cream"
              }`}
            >
              {t("nav.workspace")}
              <span className="rounded-md bg-cream px-1.5 py-0.5 text-[10px] font-bold leading-none text-ink">
                {t("nav.new")}
              </span>
            </button>
          </li>
          <li className="relative" ref={aboutRef}>
            <button
              type="button"
              aria-expanded={aboutOpen}
              aria-haspopup="true"
              aria-controls="about-menu"
              onClick={() => setAboutOpen((v) => !v)}
              className={`${linkBase} flex items-center gap-1 ${
                aboutActive ? "text-cream" : "text-cream/65 hover:text-cream"
              }`}
            >
              {t("nav.about")}
              <ChevronDown
                className={`size-4 transition-transform duration-300 ${aboutOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            {aboutOpen && (
              <div
                id="about-menu"
                className="pop-in absolute left-1/2 top-full mt-3 w-72 -translate-x-1/2 rounded-2xl border border-cream/10 bg-ink-2/95 p-2 shadow-2xl backdrop-blur-xl"
              >
                {translatedAboutLinks.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="group flex items-start justify-between gap-3 rounded-xl p-3 transition-colors hover:bg-cream/5"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-cream">{item.label}</span>
                      <span className="mt-0.5 block text-xs text-cream/50">{item.hint}</span>
                    </span>
                    <ArrowUpRight
                      className="mt-0.5 size-4 text-cream/40 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-mint"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            )}
          </li>
          <li>
            <NavLink to="/faqs" className={navClass}>
              {t("nav.faqs")}
            </NavLink>
          </li>
        </ul>

        <div className="ml-2 flex shrink-0 items-center gap-2">
          {/* Language Selector (replaces Ask AI button) */}
          <div className="relative hidden md:block" ref={langRef}>
            <button
              type="button"
              onClick={() => setLangOpen((v) => !v)}
              aria-expanded={langOpen}
              aria-haspopup="menu"
              aria-label={t("nav.language")}
              className="flex items-center gap-2 rounded-full border border-cream/15 px-4 py-2 text-sm font-medium text-cream/85 transition-colors hover:border-mint/60 hover:text-mint"
            >
              <Globe className="size-4" aria-hidden="true" />
              <span>{activeLang.short}</span>
              <ChevronDown
                className={`size-3.5 transition-transform duration-200 ${langOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            {langOpen && (
              <div
                role="menu"
                aria-label={t("nav.language")}
                className="pop-in absolute right-0 top-full mt-2.5 w-44 rounded-2xl border border-cream/12 bg-ink-2/95 p-1.5 shadow-2xl backdrop-blur-xl"
              >
                {languages.map((lang) => {
                  const selected = lang.code === language;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setLanguage(lang.code);
                        setLangOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                        selected ? "bg-mint text-ink" : "text-cream/85 hover:bg-cream/8 hover:text-cream"
                      }`}
                    >
                      <span>{lang.native}</span>
                      {selected && <Check className="size-4" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {user ? (
            <button
              type="button"
              onClick={signOut}
              className="hidden items-center gap-2 rounded-full bg-cream px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-mint md:flex"
            >
              <LogOut className="size-4" aria-hidden="true" />
              {t("nav.signOut")}
            </button>
          ) : (
            <Link
              to="/login"
              className="hidden rounded-full bg-cream px-5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-mint md:block"
            >
              {t("nav.signIn")}
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="grid size-10 place-items-center rounded-xl border border-cream/15 bg-cream/5 text-cream transition-colors hover:bg-cream/10 lg:hidden"
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </nav>

      {mobileOpen && (
        <div
          id="mobile-menu"
          className="fade-in mx-auto mt-2 max-w-7xl rounded-2xl border border-cream/10 bg-ink/95 p-4 backdrop-blur-xl lg:hidden"
        >
          <ul className="flex flex-col">
            {[
              { to: "/", label: t("nav.home") },
              { to: "/community", label: t("nav.community") },
              { action: openWorkspace, label: t("nav.workspace"), badge: true },
              { to: "/about", label: t("nav.aboutUs") },
              { to: "/contact", label: t("nav.contactUs") },
              { to: "/faqs", label: t("nav.faqs") },
            ].map((item, i) => (
              <li
                key={item.label}
                className="pop-in border-b border-cream/10 last:border-none"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                {item.to ? (
                  <Link
                    to={item.to}
                    className="flex items-center justify-between py-4 text-2xl font-semibold tracking-tight text-cream"
                  >
                    {item.label}
                    <ArrowUpRight className="size-5 text-cream/40" aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      item.action();
                    }}
                    className="flex w-full items-center justify-between py-4 text-left text-2xl font-semibold tracking-tight text-cream"
                  >
                    <span className="flex items-center gap-2">
                      {item.label}
                      <span className="rounded-md bg-cream px-1.5 py-0.5 text-[10px] font-bold text-ink">New</span>
                    </span>
                    <ArrowUpRight className="size-5 text-cream/40" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5 rounded-full border border-cream/15 p-1">
              {languages.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={`rounded-full py-2 text-xs font-semibold transition-colors ${
                    language === lang.code ? "bg-mint text-ink" : "text-cream/80 hover:bg-cream/10"
                  }`}
                >
                  {lang.native}
                </button>
              ))}
            </div>
            {user ? (
              <button
                type="button"
                onClick={signOut}
                className="w-full rounded-full bg-cream py-3 text-sm font-semibold text-ink"
              >
                {t("nav.signOut")}
              </button>
            ) : (
              <Link to="/login" className="block w-full rounded-full bg-mint py-3 text-center text-sm font-semibold text-ink">
                {t("nav.signIn")}
              </Link>
            )}
          </div>
        </div>
      )}
      </div>
    </header>
  );
}
