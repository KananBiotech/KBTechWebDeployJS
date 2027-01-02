import { useMemo, useState } from "react";
import { ArrowLeft, Info } from "lucide-react";
import { Link } from "react-router-dom";
import { FARM_ROUTES, formatINR } from "./farmShared.js";

export default function FeedCalculationPage({ weather, onBack, backLabel = "Back" }) {
  const [fishCount, setFishCount] = useState("5000");
  const [avgWeightG, setAvgWeightG] = useState("250");
  const [feedingRatePct, setFeedingRatePct] = useState("3");
  const [mealsPerDay, setMealsPerDay] = useState("2");
  const [feedCostPerKg, setFeedCostPerKg] = useState("45");

  const metrics = useMemo(() => {
    const count = Math.max(0, Number(fishCount) || 0);
    const weightKg = Math.max(0, Number(avgWeightG) || 0) / 1000;
    const rate = Math.max(0, Number(feedingRatePct) || 0) / 100;
    const meals = Math.max(1, Number(mealsPerDay) || 1);
    const cost = Math.max(0, Number(feedCostPerKg) || 0);

    const biomassKg = count * weightKg;
    const dailyFeedKg = biomassKg * rate;
    const perMealKg = dailyFeedKg / meals;
    const dailyCost = dailyFeedKg * cost;

    return {
      biomassKg,
      dailyFeedKg,
      perMealKg,
      dailyCost,
      monthlyCost: dailyCost * 30,
    };
  }, [fishCount, avgWeightG, feedingRatePct, mealsPerDay, feedCostPerKg]);

  const currentTemp = weather?.current?.temperature ?? weather?.temperature;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald transition-colors hover:text-ink"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {backLabel}
            </button>
          ) : (
            <Link
              to={FARM_ROUTES.overview}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald transition-colors hover:text-ink"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back to Farm Management
            </Link>
          )}
          <div className="mt-2 flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl border border-ink/10 bg-white p-1.5 shadow-xs">
              <img
                src="/feed-calculation-logo.png"
                alt="Feed Calculation"
                className="size-full object-contain"
              />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Feed Calculation
              </h1>
              <p className="text-sm text-ink/60">
                Calculate accurate daily feed rations based on pond stock and average body weight.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="space-y-6 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-7 lg:col-span-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink/70">Fish Count</span>
              <input
                type="number"
                min="0"
                value={fishCount}
                onChange={(e) => setFishCount(e.target.value)}
                className="h-11 w-full rounded-xl border border-ink/15 bg-cream/40 px-3.5 text-sm font-semibold outline-none focus:border-emerald"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink/70">
                Avg Weight (g)
              </span>
              <input
                type="number"
                min="0"
                value={avgWeightG}
                onChange={(e) => setAvgWeightG(e.target.value)}
                className="h-11 w-full rounded-xl border border-ink/15 bg-cream/40 px-3.5 text-sm font-semibold outline-none focus:border-emerald"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink/70">
                Feeding Rate (%)
              </span>
              <input
                type="number"
                min="0"
                step="0.1"
                value={feedingRatePct}
                onChange={(e) => setFeedingRatePct(e.target.value)}
                className="h-11 w-full rounded-xl border border-ink/15 bg-cream/40 px-3.5 text-sm font-semibold outline-none focus:border-emerald"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink/70">Meals / Day</span>
              <select
                value={mealsPerDay}
                onChange={(e) => setMealsPerDay(e.target.value)}
                className="h-11 w-full rounded-xl border border-ink/15 bg-cream/40 px-3.5 text-sm font-semibold outline-none focus:border-emerald"
              >
                <option value="1">1 meal</option>
                <option value="2">2 meals</option>
                <option value="3">3 meals</option>
                <option value="4">4 meals</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink/70">
                Feed Cost (₹ / kg)
              </span>
              <input
                type="number"
                min="0"
                value={feedCostPerKg}
                onChange={(e) => setFeedCostPerKg(e.target.value)}
                className="h-11 w-full rounded-xl border border-ink/15 bg-cream/40 px-3.5 text-sm font-semibold outline-none focus:border-emerald"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            <div className="rounded-2xl border border-ink/10 bg-cream/60 p-4">
              <p className="text-[11px] font-medium text-ink/55">Total Biomass</p>
              <p className="mt-1 text-2xl font-bold text-ink">{metrics.biomassKg.toFixed(1)} kg</p>
            </div>
            <div className="rounded-2xl border border-emerald/25 bg-sage/60 p-4">
              <p className="text-[11px] font-medium text-emerald">Daily Feed</p>
              <p className="mt-1 text-2xl font-bold text-emerald">
                {metrics.dailyFeedKg.toFixed(2)} kg
              </p>
            </div>
            <div className="rounded-2xl border border-ink/10 bg-cream/60 p-4">
              <p className="text-[11px] font-medium text-ink/55">Per Meal</p>
              <p className="mt-1 text-2xl font-bold text-ink">{metrics.perMealKg.toFixed(2)} kg</p>
            </div>
            <div className="rounded-2xl border border-ink/10 bg-ink p-4 text-cream">
              <p className="text-[11px] font-medium text-cream/65">Est. Daily Cost</p>
              <p className="mt-1 text-2xl font-bold text-mint">{formatINR(metrics.dailyCost)}</p>
              <p className="mt-0.5 text-[10px] text-cream/55">
                ~{formatINR(metrics.monthlyCost)} / 30 days
              </p>
            </div>
          </div>
        </section>

        <aside className="space-y-3 rounded-[26px] border border-ink/10 bg-sage/45 p-5 sm:p-6 lg:col-span-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink">
            <Info className="size-4 text-emerald" aria-hidden="true" />
            Feeding Tips
          </h2>
          {Number.isFinite(Number(currentTemp)) && (
            <div className="rounded-2xl border border-emerald/20 bg-paper p-3.5 text-xs">
              <p className="font-bold text-emerald">
                Live temp: {Math.round(Number(currentTemp))}°C
              </p>
              <p className="mt-1 text-ink/65">
                Adjust feeding ratio when water temperature drops below 22°C or spikes above 32°C.
              </p>
            </div>
          )}
          <div className="rounded-2xl border border-ink/8 bg-paper p-3.5 text-xs">
            <p className="font-bold text-ink">Split feeding improves FCR</p>
            <p className="mt-1 leading-relaxed text-ink/60">
              Feed 2–3 smaller meals daily during warm hours to cut waste and keep ammonia low.
            </p>
          </div>
          <div className="rounded-2xl border border-ink/8 bg-paper p-3.5 text-xs">
            <p className="font-bold text-ink">Check feed tray after 45 min</p>
            <p className="mt-1 leading-relaxed text-ink/60">
              If feed remains uneaten, reduce the next meal by 10–15% and inspect dissolved oxygen.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
