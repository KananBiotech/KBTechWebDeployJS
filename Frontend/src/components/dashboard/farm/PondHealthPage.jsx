import { useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Info } from "lucide-react";
import { Link } from "react-router-dom";
import { evaluateRange, FARM_ROUTES, STATUS_STYLES } from "./farmShared.js";

export default function PondHealthPage({ weather }) {
  const [ph, setPh] = useState("7.4");
  const [dissolvedOxygen, setDissolvedOxygen] = useState("6.2");
  const [waterTemp, setWaterTemp] = useState("27");
  const [ammonia, setAmmonia] = useState("0.02");

  const analysis = useMemo(() => {
    const phStatus = evaluateRange(ph, 6.8, 8.2, 6.2, 8.8);
    const doStatus = evaluateRange(dissolvedOxygen, 5.0, 9.5, 3.5, 11.0);
    const tempStatus = evaluateRange(waterTemp, 24, 30, 18, 34);
    const ammNum = Number(ammonia);
    const ammoniaStatus = !Number.isFinite(ammNum)
      ? { level: "caution", statusLabel: "Enter reading" }
      : ammNum <= 0.05
        ? { level: "optimal", statusLabel: "Optimal" }
        : ammNum <= 0.2
          ? { level: "caution", statusLabel: "Caution" }
          : { level: "critical", statusLabel: "Action needed" };

    const items = [
      { key: "pH", label: "pH Level", value: `${ph || "—"}`, target: "6.8 – 8.2", ...phStatus },
      {
        key: "DO",
        label: "Dissolved Oxygen",
        value: `${dissolvedOxygen || "—"} mg/L`,
        target: "5.0 – 9.5 mg/L",
        ...doStatus,
      },
      {
        key: "Temp",
        label: "Water Temp",
        value: `${waterTemp || "—"} °C`,
        target: "24 – 30 °C",
        ...tempStatus,
      },
      {
        key: "NH3",
        label: "Ammonia (NH₃)",
        value: `${ammonia || "—"} mg/L`,
        target: "≤ 0.05 mg/L",
        ...ammoniaStatus,
      },
    ];

    const hasCritical = items.some((i) => i.level === "critical");
    const hasCaution = items.some((i) => i.level === "caution");
    const overall = hasCritical
      ? {
          level: "critical",
          label: "Immediate attention needed",
          advice: "Run aerators, pause heavy feeding, and exchange 20–30% water where safe.",
        }
      : hasCaution
        ? {
            level: "caution",
            label: "Monitor pond closely",
            advice: "Recheck water parameters in 6–12 hours and adjust feeding rate slightly.",
          }
        : {
            level: "optimal",
            label: "Pond water looks healthy",
            advice: "Continue regular aeration, split feeding, and morning DO monitoring.",
          };

    return { items, overall };
  }, [ph, dissolvedOxygen, waterTemp, ammonia]);

  const currentTemp = weather?.current?.temperature ?? weather?.temperature;

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={FARM_ROUTES.overview}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Farm Management
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl border border-ink/10 bg-white p-1.5 shadow-xs">
            <img
              src="/pond-health-logo.png"
              alt="Pond Health Analysis"
              className="size-full object-contain"
            />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Pond Health Analysis
            </h1>
            <p className="text-sm text-ink/60">
              Enter your latest water test readings to check pond condition and corrective steps.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="space-y-5 rounded-[26px] border border-ink/10 bg-paper p-5 shadow-[0_14px_40px_-28px_rgba(7,17,14,0.22)] sm:p-7 lg:col-span-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink/70">pH (6.8–8.2)</span>
              <input
                type="number"
                step="0.1"
                value={ph}
                onChange={(e) => setPh(e.target.value)}
                className="h-11 w-full rounded-xl border border-ink/15 bg-cream/40 px-3.5 text-sm font-semibold outline-none focus:border-emerald"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink/70">DO (mg/L)</span>
              <input
                type="number"
                step="0.1"
                value={dissolvedOxygen}
                onChange={(e) => setDissolvedOxygen(e.target.value)}
                className="h-11 w-full rounded-xl border border-ink/15 bg-cream/40 px-3.5 text-sm font-semibold outline-none focus:border-emerald"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink/70">Temp (°C)</span>
              <input
                type="number"
                step="0.5"
                value={waterTemp}
                onChange={(e) => setWaterTemp(e.target.value)}
                className="h-11 w-full rounded-xl border border-ink/15 bg-cream/40 px-3.5 text-sm font-semibold outline-none focus:border-emerald"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-ink/70">Ammonia (mg/L)</span>
              <input
                type="number"
                step="0.01"
                value={ammonia}
                onChange={(e) => setAmmonia(e.target.value)}
                className="h-11 w-full rounded-xl border border-ink/15 bg-cream/40 px-3.5 text-sm font-semibold outline-none focus:border-emerald"
              />
            </label>
          </div>

          <div
            className={`flex items-start gap-3 rounded-2xl border p-4 ${
              STATUS_STYLES[analysis.overall.level]
            }`}
          >
            {analysis.overall.level === "optimal" ? (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            )}
            <div>
              <p className="text-sm font-bold">{analysis.overall.label}</p>
              <p className="mt-0.5 text-xs opacity-90">{analysis.overall.advice}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {analysis.items.map((item) => (
              <div key={item.key} className="rounded-2xl border border-ink/10 bg-cream/55 p-4">
                <p className="text-[11px] text-ink/55">{item.label}</p>
                <p className="mt-1 text-lg font-bold text-ink">{item.value}</p>
                <span
                  className={`mt-2 inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                    STATUS_STYLES[item.level]
                  }`}
                >
                  {item.statusLabel}
                </span>
                <p className="mt-1.5 text-[10px] text-ink/45">Ideal: {item.target}</p>
              </div>
            ))}
          </div>
        </section>

        <aside className="space-y-3 rounded-[26px] border border-ink/10 bg-sage/45 p-5 sm:p-6 lg:col-span-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink">
            <Info className="size-4 text-emerald" aria-hidden="true" />
            Water Quality Notes
          </h2>
          {Number.isFinite(Number(currentTemp)) && (
            <div className="rounded-2xl border border-emerald/20 bg-paper p-3.5 text-xs">
              <p className="font-bold text-emerald">
                Live ambient temp: {Math.round(Number(currentTemp))}°C
              </p>
              <p className="mt-1 text-ink/65">
                Higher air temperature lowers oxygen solubility—monitor DO closely overnight.
              </p>
            </div>
          )}
          <div className="rounded-2xl border border-ink/8 bg-paper p-3.5 text-xs">
            <p className="font-bold text-ink">Best time to check DO</p>
            <p className="mt-1 leading-relaxed text-ink/60">
              Measure dissolved oxygen early morning (5–7 AM) when pond levels are lowest.
            </p>
          </div>
          <div className="rounded-2xl border border-ink/8 bg-paper p-3.5 text-xs">
            <p className="font-bold text-ink">pH swings after rainfall</p>
            <p className="mt-1 leading-relaxed text-ink/60">
              Heavy rain runoff can drop pH rapidly; test again within 6 hours of storms.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
