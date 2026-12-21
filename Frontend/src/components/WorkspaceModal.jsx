import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Check, X } from "lucide-react";
import { useUI } from "../context/UIContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { PAGE_TEXT } from "../i18n/pagesTranslations.js";

export default function WorkspaceModal() {
  const { workspaceOpen, closeWorkspace } = useUI();
  const { user } = useAuth();
  const { language } = useLanguage();
  const txt = (PAGE_TEXT[language] || PAGE_TEXT.en).modal;
  const navigate = useNavigate();
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (workspaceOpen && !dialog.open) dialog.showModal();
    if (!workspaceOpen && dialog.open) dialog.close();
  }, [workspaceOpen]);

  const go = (path) => {
    closeWorkspace();
    navigate(path);
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={closeWorkspace}
      onClick={(e) => e.target === dialogRef.current && closeWorkspace()}
      aria-labelledby="workspace-title"
      className="m-auto w-[min(92vw,640px)] overflow-visible bg-transparent p-0 backdrop:bg-ink/60 backdrop:backdrop-blur-md"
    >
      {workspaceOpen && (
        <div className="pop-in relative overflow-hidden rounded-[28px] bg-paper p-7 text-ink shadow-2xl sm:p-12">
          <div
            className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-mint/40 blur-3xl"
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={closeWorkspace}
            aria-label="Close"
            className="absolute top-5 right-5 grid size-10 place-items-center rounded-full border border-ink/10 bg-paper transition-colors hover:bg-ink hover:text-cream"
          >
            <X className="size-4" />
          </button>
          <p className="relative text-[11px] font-semibold text-ink/50">{txt.eyebrow}</p>
          <h2
            id="workspace-title"
            className="relative mt-5 text-4xl leading-[1] font-bold tracking-tight sm:text-6xl"
          >
            {txt.title1}
            <span className="block text-emerald">{txt.title2}</span>
          </h2>
          <p className="relative mt-6 max-w-md text-pretty text-ink/60">{txt.body}</p>
          <ul className="relative mt-7 space-y-3">
            {txt.points.map((p) => (
              <li key={p} className="flex items-center gap-3 text-sm text-ink/75">
                <Check className="size-4 text-emerald" aria-hidden="true" />
                {p}
              </li>
            ))}
          </ul>
          <div className="relative mt-9 flex flex-wrap items-center gap-3">
            {user ? (
              <button
                type="button"
                onClick={() => go("/dashboard")}
                className="group inline-flex h-13 items-center gap-3 rounded-xl bg-ink px-6 py-4 font-semibold text-cream transition-colors hover:bg-emerald"
              >
                {txt.openWorkspace}
                <ArrowUpRight className="size-4 transition-transform group-hover:rotate-45" aria-hidden="true" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => go("/login")}
                  className="group inline-flex items-center gap-3 rounded-xl bg-ink px-6 py-4 font-semibold text-cream transition-colors hover:bg-emerald"
                >
                  {txt.explore}
                  <ArrowUpRight className="size-4 transition-transform group-hover:rotate-45" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => go("/register")}
                  className="rounded-xl px-5 py-4 font-semibold text-ink/70 transition-colors hover:bg-ink/5 hover:text-ink"
                >
                  {txt.createAccount}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
