import {
  ArrowRight,
  BarChart3,
  Beaker,
  Droplets,
  Fish,
  Wallet,
} from "lucide-react";
import { computeSeasonAnalytics, formatINR } from "./seasonStorage.js";

const SERVICE_ITEMS = [
  {
    id: "water-app",
    title: "Water Application",
    subtitle: "Liming, Salt + KMnO₄, Probiotic & more",
    icon: Beaker,
  },
  {
    id: "water-params",
    title: "Water Parameter",
    subtitle: "pH, Ammonia, Hardness & trend plot",
    icon: Droplets,
  },
  {
    id: "sampling",
    title: "Sampling Details",
    subtitle: "ABW, weight gain, SR & biomass",
    icon: Fish,
  },
  {
    id: "accounts",
    title: "Financial Account",
    subtitle: "Inputs vs Sales, profit & loss",
    icon: Wallet,
  },
];

export default function ExploreServicesSection({ seasons = [], onOpenService }) {
  const latestSeason = seasons[0] || null;
  const analytics = latestSeason ? computeSeasonAnalytics(latestSeason) : null;

  return (
    <section
      aria-label="Explore our farm management services"
      className="w-full border-b border-emerald/10 bg-[#f5fbf7]"
    >
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-7">
        {/* Heading row */}
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-[20px] font-extrabold tracking-tight text-[#0b7a53] sm:text-[23px]">
              Explore Our Services
            </h2>
            <p className="mt-0.5 text-[11px] text-ink/60 sm:text-xs">
              Farm Management for Farmer, Doctor &amp; User
              {latestSeason && analytics ? (
                <>
                  {" "}
                  • Active: <strong className="text-ink/80">{latestSeason.name}</strong> (
                  <span className={analytics.isProfit ? "font-semibold text-[#0b7a53]" : "font-semibold text-red-600"}>
                    {analytics.isProfit ? "+" : ""}
                    {formatINR(analytics.netProfitLoss)}
                  </span>
                  )
                </>
              ) : null}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenService("overview")}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0b7a53] transition-colors hover:text-ink"
          >
            <BarChart3 className="size-3.5" aria-hidden="true" />
            <span>{latestSeason ? "All Graphs & Analysis" : "Open Farm Hub"}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Clean compact horizontal white button cards (2x2 mobile / 4-col desktop) */}
        <div className="grid grid-cols-1 gap-3 min-[430px]:grid-cols-2 lg:grid-cols-4">
          {SERVICE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenService(item.id)}
                className="group flex items-center gap-3 rounded-2xl border border-emerald/20 bg-white px-3.5 py-3 text-left shadow-[0_8px_22px_-16px_rgba(11,122,83,0.4)] transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald/55 hover:shadow-[0_14px_28px_-18px_rgba(11,122,83,0.55)] active:translate-y-0"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#d6f0e2] text-[#0b7a53] transition-transform duration-200 group-hover:scale-105">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-tight font-bold text-ink group-hover:text-[#0b7a53] sm:text-sm">
                    {item.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink/60 sm:text-xs">
                    {item.subtitle}
                  </p>
                </div>
                <ArrowRight
                  className="size-4 shrink-0 text-emerald/45 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#0b7a53]"
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
