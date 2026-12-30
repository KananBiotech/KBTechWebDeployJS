import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { FARM_MODULES } from "./farm/farmShared.js";

export default function FarmManagementView() {
  return (
    <div className="space-y-8">
      {/* Header */}
      <header>
        <p className="text-xs font-bold tracking-wider text-emerald uppercase">
          Farm Management
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Manage your farm operations
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-ink/60">
          Choose a module below to open its dedicated page for calculations, tracking, and analysis.
        </p>
      </header>

      {/* Balanced 4-Column Card Grid — compact cards filling full width */}
      <section
        aria-label="Farm management modules"
        className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {FARM_MODULES.map((mod) => {
          return (
            <Link
              key={mod.id}
              to={mod.path}
              className="group flex h-full flex-col justify-between rounded-[22px] border border-ink/10 bg-paper p-5 text-left text-ink shadow-[0_10px_28px_-22px_rgba(7,17,14,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald/50 hover:shadow-[0_18px_38px_-24px_rgba(11,122,83,0.3)]"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="grid size-13 shrink-0 place-items-center overflow-hidden rounded-2xl border border-ink/8 bg-white p-2 shadow-xs transition-transform duration-200 group-hover:scale-105">
                  <img
                    src={mod.logo}
                    alt={mod.title}
                    className="size-full object-contain"
                  />
                </span>
                <ChevronRight
                  className="mt-1 size-5 shrink-0 text-ink/30 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-emerald"
                  aria-hidden="true"
                />
              </div>

              <div className="mt-5">
                <h2 className="text-[16px] leading-snug font-bold tracking-tight text-ink">
                  {mod.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-ink/60">
                  {mod.subtitle}
                </p>
              </div>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
